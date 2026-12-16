<?php
/**
 * 移除學員 API：空目標 / 非法 ID 必須回 400（Issue #274）
 *
 * 問題：POST /power-course/courses/remove-students 在缺少或空的 user_ids / course_ids 時，
 * 迴圈執行 0 次，卻仍回 200 + remove_students_success；另外只讀 get_body_params()，
 * application/json body 會被當成空集合。
 *
 * @group student
 * @group issue-274
 */

declare( strict_types=1 );

namespace Tests\Integration\Student;

use Tests\Integration\TestCase;
use J7\PowerCourse\Api\Course as CourseApi;
use J7\PowerCourse\Resources\Course\LifeCycle;

/**
 * Class RemoveStudentsGuardTest
 */
class RemoveStudentsGuardTest extends TestCase {

	/** @var int 測試課程 ID */
	private int $course_id;

	/** @var int 已加入課程的學員 */
	private int $student_id;

	/** @var int remove action 觸發次數 */
	private int $remove_fired = 0;

	/** 初始化依賴 */
	protected function configure_dependencies(): void {
		// 直接呼叫 REST callback
	}

	/** 每個測試前建立資料 */
	public function set_up(): void {
		parent::set_up();

		\wp_set_current_user( $this->factory()->user->create( [ 'role' => 'administrator' ] ) );

		$this->course_id  = $this->create_course( [ 'post_title' => '移除學員防呆測試課' ] );
		$this->student_id = $this->factory()->user->create( [ 'user_login' => 'remove_guard_' . uniqid() ] );
		$this->enroll_user_to_course( $this->student_id, $this->course_id, 0 );

		$this->remove_fired = 0;
		\add_action( LifeCycle::AFTER_REMOVE_STUDENT_FROM_COURSE_ACTION, [ $this, 'count_remove' ], 1 );
	}

	/** 每個測試後移除計數 hook */
	public function tear_down(): void {
		\remove_action( LifeCycle::AFTER_REMOVE_STUDENT_FROM_COURSE_ACTION, [ $this, 'count_remove' ], 1 );
		parent::tear_down();
	}

	/** 計數 remove action */
	public function count_remove(): void {
		++$this->remove_fired;
	}

	/**
	 * 以 form body 呼叫 callback
	 *
	 * @param array<string, mixed> $body body params
	 * @return \WP_REST_Response
	 */
	private function call_with_body( array $body ): \WP_REST_Response {
		$request = new \WP_REST_Request( 'POST', '/power-course/courses/remove-students' );
		$request->set_body_params( $body );
		return CourseApi::instance()->post_courses_remove_students_callback( $request );
	}

	/**
	 * 非法輸入一律 400，且不觸發任何移除
	 *
	 * @return array<string, array{0: array<string, mixed>}>
	 */
	public function invalid_bodies(): array {
		return [
			'空 body'              => [ [] ],
			'缺 course_ids'        => [ [ 'user_ids' => [ '1' ] ] ],
			'缺 user_ids'          => [ [ 'course_ids' => [ '1' ] ] ],
			'user_ids 空陣列'       => [ [ 'user_ids' => [], 'course_ids' => [ '1' ] ] ],
			'course_ids 空陣列'     => [ [ 'user_ids' => [ '1' ], 'course_ids' => [] ] ],
			'user_ids 是字串'       => [ [ 'user_ids' => '1', 'course_ids' => [ '1' ] ] ],
			'含 0'                 => [ [ 'user_ids' => [ '0' ], 'course_ids' => [ '1' ] ] ],
			'含負數'                => [ [ 'user_ids' => [ '-3' ], 'course_ids' => [ '1' ] ] ],
			'含非數字'              => [ [ 'user_ids' => [ 'abc' ], 'course_ids' => [ '1' ] ] ],
			'合法與非法混合整批拒絕' => [ [ 'user_ids' => [ '1', 'x' ], 'course_ids' => [ '1' ] ] ],
		];
	}

	/**
	 * @test
	 * @group error
	 * @dataProvider invalid_bodies
	 *
	 * @param array<string, mixed> $body body params
	 */
	public function test_空目標或非法ID_回400且不移除( array $body ): void {
		$response = $this->call_with_body( $body );

		$this->assertSame( 400, $response->get_status() );
		$data = (array) $response->get_data();
		$this->assertSame( 'remove_students_failed', $data['code'] ?? null );
		$this->assertSame( 0, $this->remove_fired, '非法輸入不得觸發移除事件' );
		$this->assert_user_has_course_access( $this->student_id, $this->course_id );
	}

	/**
	 * @test
	 * @group happy
	 */
	public function test_form_body_有效目標_移除成功且回應格式不變(): void {
		$response = $this->call_with_body(
			[
				'user_ids'   => [ (string) $this->student_id ],
				'course_ids' => [ (string) $this->course_id ],
			]
		);

		$this->assertSame( 200, $response->get_status() );
		$data = (array) $response->get_data();
		$this->assertSame( 'remove_students_success', $data['code'] ?? null );
		$this->assertSame( (string) $this->student_id, $data['data']['user_ids'] ?? null );
		$this->assertSame( (string) $this->course_id, $data['data']['course_ids'] ?? null );
		$this->assertSame( 1, $this->remove_fired );
		$this->assert_user_has_no_course_access( $this->student_id, $this->course_id );
	}

	/**
	 * @test
	 * @group happy
	 */
	public function test_json_body_有效目標_移除成功(): void {
		$request = new \WP_REST_Request( 'POST', '/power-course/courses/remove-students' );
		$request->set_header( 'Content-Type', 'application/json' );
		$request->set_body(
			(string) \wp_json_encode(
				[
					'user_ids'   => [ $this->student_id ],
					'course_ids' => [ $this->course_id ],
				]
			)
		);

		$response = CourseApi::instance()->post_courses_remove_students_callback( $request );

		$this->assertSame( 200, $response->get_status(), (string) \wp_json_encode( $response->get_data() ) );
		$this->assertSame( 1, $this->remove_fired );
		$this->assert_user_has_no_course_access( $this->student_id, $this->course_id );
	}

	/**
	 * @test
	 * @group edge
	 */
	public function test_json_body_空陣列_回400(): void {
		$request = new \WP_REST_Request( 'POST', '/power-course/courses/remove-students' );
		$request->set_header( 'Content-Type', 'application/json' );
		$request->set_body( '{"user_ids":[],"course_ids":[]}' );

		$response = CourseApi::instance()->post_courses_remove_students_callback( $request );

		$this->assertSame( 400, $response->get_status() );
		$this->assertSame( 0, $this->remove_fired );
	}

	/**
	 * @test
	 * @group edge
	 */
	public function test_重複ID_只移除一次(): void {
		$response = $this->call_with_body(
			[
				'user_ids'   => [ (string) $this->student_id, (string) $this->student_id ],
				'course_ids' => [ (string) $this->course_id ],
			]
		);

		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( 1, $this->remove_fired );
	}
}
