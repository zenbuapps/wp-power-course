<?php
/**
 * 刪除公告 API 整合測試
 *
 * Feature: specs/features/announcement/刪除公告.feature
 *
 * 沒有明確帶 force=true 的呼叫一律只移到回收桶；帶了才永久刪除。
 *
 * @group announcement
 * @group api
 */

declare( strict_types=1 );

namespace Tests\Integration\Announcement;

use Tests\Integration\TestCase;
use J7\PowerCourse\Resources\Announcement\Service\Crud;

/**
 * Class AnnouncementDeleteApiTest
 */
class AnnouncementDeleteApiTest extends TestCase {

	/** @var int 不存在的公告 ID */
	private const MISSING_ID = 99999999;

	/** @var int 課程 ID */
	private int $course_id;

	protected function configure_dependencies(): void {
	}

	public function set_up(): void {
		parent::set_up();
		\wp_set_current_user( $this->factory()->user->create( [ 'role' => 'administrator' ] ) );
		$this->course_id = $this->create_course( [ 'post_title' => '刪除公告測試課程' ] );
	}

	/**
	 * 建立公告
	 *
	 * @param bool $trashed 是否先移到回收桶.
	 */
	private function create_announcement( bool $trashed = false ): int {
		$id = Crud::create(
			[
				'post_title'       => '公告',
				'parent_course_id' => $this->course_id,
			]
		);
		if ( $trashed ) {
			Crud::delete( $id );
			$this->assertSame( 'trash', \get_post_status( $id ) );
		}
		return $id;
	}

	/**
	 * 送出刪除請求
	 *
	 * @param string                    $path 端點路徑.
	 * @param array<string, mixed>|null $body JSON body，null 為不帶 body（舊的呼叫方式）.
	 */
	private function send_delete( string $path, ?array $body = null ): \WP_REST_Response {
		$request = new \WP_REST_Request( 'DELETE', "/power-course/{$path}" );
		if ( null !== $body ) {
			$request->set_header( 'Content-Type', 'application/json' );
			$request->set_body( (string) \wp_json_encode( $body ) );
		}
		return \rest_get_server()->dispatch( $request );
	}

	/**
	 * 斷言公告與它的 post meta 都已從資料庫移除
	 *
	 * @param int $id 公告 ID.
	 */
	private function assert_gone( int $id ): void {
		global $wpdb;
		$this->assertNull( \get_post( $id ) );
		$this->assertSame(
			'0',
			$wpdb->get_var( $wpdb->prepare( "SELECT COUNT(*) FROM {$wpdb->postmeta} WHERE post_id = %d", $id ) )
		);
	}

	/**
	 * @test
	 * @group happy
	 */
	public function test_回收桶內的公告帶force會永久刪除並清掉meta(): void {
		$id = $this->create_announcement( true );
		$this->assertNotEmpty( \get_post_meta( $id ) );

		$response = $this->send_delete( "announcements/{$id}", [ 'force' => true ] );

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( 'delete_success', $response->get_data()['code'] );
		$this->assertSame( [ 'id' => $id ], $response->get_data()['data'] );
		$this->assert_gone( $id );
	}

	/**
	 * @test
	 * @group happy
	 */
	public function test_一般刪除移到回收桶且可還原(): void {
		$id = $this->create_announcement();

		$this->assertSame( 200, $this->send_delete( "announcements/{$id}" )->get_status() );
		$this->assertSame( 'trash', \get_post_status( $id ) );

		$request = new \WP_REST_Request( 'POST', "/power-course/announcements/{$id}/restore" );
		$this->assertSame( 200, \rest_get_server()->dispatch( $request )->get_status() );
		$this->assertSame( 'publish', \get_post_status( $id ) );
	}

	/**
	 * 向後相容：回收桶內的公告，舊呼叫回成功但不刪除
	 *
	 * @test
	 * @group edge
	 * @dataProvider provide_non_force_bodies
	 *
	 * @param array<string, mixed>|null $body JSON body.
	 */
	public function test_沒有要求永久刪除時回收桶內的公告會保留( ?array $body ): void {
		$id = $this->create_announcement( true );

		$this->assertSame( 200, $this->send_delete( "announcements/{$id}", $body )->get_status() );
		$this->assertSame( 'trash', \get_post_status( $id ) );
	}

	/**
	 * 批次刪除與單筆同一套判斷
	 *
	 * @test
	 * @group edge
	 * @dataProvider provide_non_force_bodies
	 *
	 * @param array<string, mixed>|null $body JSON body.
	 */
	public function test_批次沒有要求永久刪除時只移到回收桶( ?array $body ): void {
		$ids = [ $this->create_announcement(), $this->create_announcement( true ) ];

		$response = $this->send_delete( 'announcements', [ 'ids' => $ids ] + ( $body ?? [] ) );

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame(
			[
				'success' => $ids,
				'failed'  => [],
			],
			$response->get_data()['data']
		);
		foreach ( $ids as $id ) {
			$this->assertSame( 'trash', \get_post_status( $id ) );
		}
	}

	/**
	 * 沒有要求永久刪除的 body
	 *
	 * @return array<string, array{0: array<string, mixed>|null}>
	 */
	public function provide_non_force_bodies(): array {
		return [
			'不帶參數'          => [ null ],
			'force=false'   => [ [ 'force' => false ] ],
			'force="false"' => [ [ 'force' => 'false' ] ],
			'force="0"'     => [ [ 'force' => '0' ] ],
		];
	}

	/**
	 * @test
	 * @group happy
	 */
	public function test_批次帶force會永久刪除_其他文章類型列為失敗(): void {
		$id      = $this->create_announcement( true );
		$page_id = $this->factory()->post->create( [ 'post_type' => 'page' ] );

		$response = $this->send_delete(
			'announcements',
			[
				'ids'   => [ $id, $page_id, self::MISSING_ID ],
				'force' => true,
			]
		);

		$this->assertSame(
			[
				'success' => [ $id ],
				'failed'  => [ $page_id, self::MISSING_ID ],
			],
			$response->get_data()['data']
		);
		$this->assert_gone( $id );
		$this->assertSame( 'publish', \get_post_status( $page_id ) );
	}

	/**
	 * @test
	 * @group security
	 * @dataProvider provide_unauthorized_roles
	 *
	 * @param string $role 角色，空字串為未登入.
	 */
	public function test_無權限不能刪除( string $role ): void {
		$id = $this->create_announcement( true );
		\wp_set_current_user( '' === $role ? 0 : $this->factory()->user->create( [ 'role' => $role ] ) );
		$status = '' === $role ? 401 : 403;

		$single = $this->send_delete( "announcements/{$id}", [ 'force' => true ] );
		$batch  = $this->send_delete(
			'announcements',
			[
				'ids'   => [ $id ],
				'force' => true,
			]
		);

		$this->assertSame( $status, $single->get_status() );
		$this->assertSame( $status, $batch->get_status() );
		$this->assertSame( 'trash', \get_post_status( $id ) );
	}

	/**
	 * 沒有管理權限的身分
	 *
	 * @return array<string, array{0: string}>
	 */
	public function provide_unauthorized_roles(): array {
		return [
			'未登入' => [ '' ],
			'訂閱者' => [ 'subscriber' ],
			'編輯'  => [ 'editor' ],
		];
	}

	/**
	 * @test
	 * @group security
	 */
	public function test_其他文章類型的ID不會被刪除(): void {
		foreach ( [ 'post', 'page', 'pc_chapter', 'product' ] as $post_type ) {
			$id       = $this->factory()->post->create( [ 'post_type' => $post_type ] );
			$response = $this->send_delete( "announcements/{$id}", [ 'force' => true ] );

			$this->assertSame( 404, $response->get_status(), $post_type );
			$this->assertSame( 'delete_failed', $response->get_data()['code'] );
			$this->assertSame( 'publish', \get_post_status( $id ), $post_type );
		}
	}

	/**
	 * @test
	 * @group error
	 */
	public function test_不存在的ID回404(): void {
		$response = $this->send_delete( 'announcements/' . self::MISSING_ID, [ 'force' => true ] );

		$this->assertSame( 404, $response->get_status() );
		$this->assertSame( 'delete_failed', $response->get_data()['code'] );
	}

	/**
	 * @test
	 * @group error
	 */
	public function test_資料庫沒刪成功時回失敗(): void {
		$id = $this->create_announcement( true );
		\add_filter( 'pre_delete_post', '__return_false' );

		$response = $this->send_delete( "announcements/{$id}", [ 'force' => true ] );

		$this->assertSame( 400, $response->get_status() );
		$this->assertSame( 'trash', \get_post_status( $id ) );
	}
}
