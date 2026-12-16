<?php
/**
 * 通行證更新路由：PUT 為正式方法，POST 為舊版編輯頁的相容層（Issue #322）
 *
 * 問題：編輯頁沿用 dataProvider 預設 update 方法送 POST /power-course/access-passes/{id}，
 * 後端只註冊 PUT，WordPress 回 rest_no_route，期限設定存不進去。
 *
 * @group access-pass
 * @group issue-322
 */

declare( strict_types=1 );

namespace J7\PowerCourse\Tests\Integration\AccessPass;

use Tests\Integration\TestCase;
use J7\PowerCourse\Resources\AccessPass\Service\Crud;

/**
 * Class UpdateAccessPassRouteTest
 */
class UpdateAccessPassRouteTest extends TestCase {

	/** @var int 課程 ID */
	private int $course_id;

	/** @var int 通行證 ID */
	private int $pass_id;

	/** 初始化依賴 */
	protected function configure_dependencies(): void {}

	/** 每個測試前建立一張「固定 3 個月」的通行證 */
	public function set_up(): void {
		parent::set_up();

		\wp_set_current_user( $this->factory()->user->create( [ 'role' => 'administrator' ] ) );
		// 確保 REST 路由已註冊
		\do_action( 'rest_api_init', \rest_get_server() );

		$this->course_id = $this->create_course( [ 'post_title' => '通行證路由測試課' ] );
		$this->pass_id   = Crud::create(
			[
				'name'        => '三個月通行證',
				'scope_type'  => 'specific',
				'course_ids'  => [ $this->course_id ],
				'limit_type'  => 'fixed',
				'limit_value' => 3,
				'limit_unit'  => 'month',
			]
		);
	}

	/**
	 * 送出更新請求並讀回
	 *
	 * @param string $method HTTP method
	 * @return array{0: \WP_REST_Response, 1: array<string, mixed>}
	 */
	private function update_with( string $method ): array {
		$request = new \WP_REST_Request( $method, "/power-course/access-passes/{$this->pass_id}" );
		$request->set_header( 'Content-Type', 'application/json' );
		$request->set_body(
			(string) \wp_json_encode(
				[
					'name'        => '三個月通行證',
					'scope_type'  => 'specific',
					'course_ids'  => [ (string) $this->course_id ],
					'limit_type'  => 'fixed',
					'limit_value' => 6,
					'limit_unit'  => 'month',
				]
			)
		);
		$response = \rest_do_request( $request );

		$read = \rest_do_request( new \WP_REST_Request( 'GET', "/power-course/access-passes/{$this->pass_id}" ) );

		return [ $response, (array) $read->get_data() ];
	}

	/**
	 * @test
	 * @group happy
	 */
	public function test_PUT更新期限_讀回為6個月且課程範圍不變(): void {
		[ $response, $record ] = $this->update_with( 'PUT' );

		$this->assertSame( 200, $response->get_status(), (string) \wp_json_encode( $response->get_data() ) );
		$this->assertSame( 6, (int) $record['limit_value'] );
		$this->assertSame( 'month', $record['limit_unit'] );
		$this->assertSame( [ $this->course_id ], array_map( 'intval', (array) $record['course_ids'] ) );
	}

	/**
	 * @test
	 * @group edge
	 */
	public function test_舊版編輯頁送POST_仍可更新不再回rest_no_route(): void {
		[ $response, $record ] = $this->update_with( 'POST' );

		$this->assertSame( 200, $response->get_status(), (string) \wp_json_encode( $response->get_data() ) );
		$this->assertSame( 'update_success', ( (array) $response->get_data() )['code'] ?? null );
		$this->assertSame( 6, (int) $record['limit_value'] );
	}

	/**
	 * @test
	 * @group security
	 */
	public function test_POST相容層_沿用相同權限_非管理者被拒(): void {
		\wp_set_current_user( $this->factory()->user->create( [ 'role' => 'subscriber' ] ) );

		[ $response ] = $this->update_with( 'POST' );

		$this->assertContains( $response->get_status(), [ 401, 403 ] );
	}
}
