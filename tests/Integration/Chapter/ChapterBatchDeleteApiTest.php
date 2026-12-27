<?php
/**
 * 批次刪除章節 API 整合測試
 *
 * 驗證 DELETE power-course/chapters：
 *   - 全部成功回 200 delete_success，data 為送出的 ids
 *   - 任一筆失敗回 400 delete_failed，message 只列出失敗的章節 ID
 *
 * phpunit.xml.dist 開啟 convertWarningsToExceptions，過程中出現 warning 會直接失敗。
 *
 * @group chapter
 * @group api
 */

declare( strict_types=1 );

namespace Tests\Integration\Chapter;

use Tests\Integration\TestCase;

/**
 * Class ChapterBatchDeleteApiTest
 */
class ChapterBatchDeleteApiTest extends TestCase {

	/** @var int 不存在的章節 ID */
	private const MISSING_ID = 99999999;

	/** @var int 課程 ID */
	private int $course_id;

	protected function configure_dependencies(): void {
	}

	public function set_up(): void {
		parent::set_up();
		\wp_set_current_user( $this->factory()->user->create( [ 'role' => 'administrator' ] ) );
		$this->course_id = $this->create_course( [ 'post_title' => '批次刪除測試課程' ] );
	}

	/**
	 * 送出批次刪除請求（前端送的 id 是字串）
	 *
	 * @param array<string, mixed> $body JSON body.
	 * @return \WP_REST_Response
	 */
	private function delete_chapters( array $body ): \WP_REST_Response {
		$request = new \WP_REST_Request( 'DELETE', '/power-course/chapters' );
		$request->set_header( 'Content-Type', 'application/json' );
		$request->set_body( (string) \wp_json_encode( $body ) );
		return \rest_get_server()->dispatch( $request );
	}

	/**
	 * 斷言全部刪除成功
	 *
	 * @param array<int> $ids 章節 ID.
	 */
	private function assert_all_deleted( array $ids ): void {
		$string_ids = array_map( 'strval', $ids );
		$response   = $this->delete_chapters( [ 'ids' => $string_ids ] );

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame(
			[
				'code'    => 'delete_success',
				'message' => \esc_html__( 'Deleted successfully', 'power-course' ),
				'data'    => $string_ids,
			],
			$response->get_data()
		);
		foreach ( $ids as $id ) {
			$this->assertSame( 'trash', \get_post_status( $id ), "章節 {$id} 應在回收桶" );
		}
	}

	/**
	 * 斷言刪除失敗，且只列出指定的失敗 ID
	 *
	 * @param array<int> $ids        送出的 ID.
	 * @param array<int> $failed_ids 預期失敗的 ID.
	 */
	private function assert_failed_with( array $ids, array $failed_ids ): void {
		$string_ids = array_map( 'strval', $ids );
		$response   = $this->delete_chapters( [ 'ids' => $string_ids ] );
		$data       = $response->get_data();

		$this->assertSame( 400, $response->get_status() );
		$this->assertSame( 'delete_failed', $data['code'] );
		$this->assertSame( $string_ids, $data['data'] );
		$this->assertStringEndsWith( ' ids:' . implode( ', ', $failed_ids ), $data['message'] );
	}

	/** @group happy */
	public function test_刪除單筆章節成功(): void {
		$this->assert_all_deleted( [ $this->create_chapter( $this->course_id ) ] );
	}

	/** @group happy */
	public function test_刪除多筆章節成功(): void {
		$this->assert_all_deleted(
			[
				$this->create_chapter( $this->course_id ),
				$this->create_chapter( $this->course_id ),
				$this->create_chapter( $this->course_id ),
			]
		);
	}

	/** @group happy */
	public function test_父章節與子章節一起刪除成功(): void {
		$parent = $this->create_chapter( $this->course_id );
		$child  = $this->create_chapter( $this->course_id, [ 'post_parent' => $parent ] );
		$this->assert_all_deleted( [ $parent, $child ] );

		// 子章節排在前面也一樣
		$parent = $this->create_chapter( $this->course_id );
		$child  = $this->create_chapter( $this->course_id, [ 'post_parent' => $parent ] );
		$this->assert_all_deleted( [ $child, $parent ] );
	}

	/** @group edge */
	public function test_已在回收桶的章節視為成功(): void {
		$trashed = $this->create_chapter( $this->course_id );
		\wp_trash_post( $trashed );
		$this->assert_all_deleted( [ $trashed, $this->create_chapter( $this->course_id ) ] );
	}

	/** @group error */
	public function test_不存在的ID回400並列出該ID(): void {
		$this->assert_failed_with( [ self::MISSING_ID ], [ self::MISSING_ID ] );
	}

	/** @group error */
	public function test_部分失敗只列出失敗的ID且其餘照常刪除(): void {
		$first   = $this->create_chapter( $this->course_id );
		$blocked = $this->create_chapter( $this->course_id );
		$last    = $this->create_chapter( $this->course_id );

		// 模擬存在但刪不掉的章節
		\add_filter(
			'pre_trash_post',
			static fn ( $check, $post ) => $post->ID === $blocked ? false : $check,
			10,
			2
		);

		$this->assert_failed_with(
			[ $first, $blocked, $last, self::MISSING_ID ],
			[ $blocked, self::MISSING_ID ]
		);
		$this->assertSame( 'trash', \get_post_status( $first ) );
		$this->assertSame( 'publish', \get_post_status( $blocked ) );
		$this->assertSame( 'trash', \get_post_status( $last ) );
	}

	/** @group error */
	public function test_全部失敗列出所有ID(): void {
		$this->assert_failed_with(
			[ self::MISSING_ID, self::MISSING_ID + 1 ],
			[ self::MISSING_ID, self::MISSING_ID + 1 ]
		);
	}

	/** @group edge */
	public function test_沒有指定章節回400且沒有warning(): void {
		foreach ( [ [ 'ids' => [] ], [ 'foo' => 'bar' ] ] as $body ) {
			$response = $this->delete_chapters( $body );
			$this->assertSame( 400, $response->get_status() );
			$this->assertSame( 'delete_failed', $response->get_data()['code'] );
		}
	}
}
