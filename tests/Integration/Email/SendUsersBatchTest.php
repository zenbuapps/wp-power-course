<?php
/**
 * 手動寄送給大量用戶：分批建立任務、建立失敗不可回成功（Issue #272）
 *
 * 問題：send-now / send-schedule 把整份收件者塞進單一 Action Scheduler 任務，
 * 約 1,100 人以上 args 超過 8000 字元上限，任務建立失敗，API 仍回 send_success。
 *
 * @group email
 * @group issue-272
 */

declare( strict_types=1 );

namespace Tests\Integration\Email;

use Tests\Integration\TestCase;
use J7\PowerCourse\PowerEmail\Resources\Email\Api as EmailApi;
use J7\PowerCourse\PowerEmail\Resources\Email\Trigger\At;
use J7\PowerCourse\PowerEmail\Resources\Email\Trigger\SendUsersQueue;

/**
 * Class SendUsersBatchTest
 */
class SendUsersBatchTest extends TestCase {

	/** @var int 模擬失敗的批次序號（1-based），0 = 不模擬 */
	private int $fail_on_call = 0;

	/** @var int pre filter 被呼叫次數 */
	private int $calls = 0;

	/** 初始化依賴 */
	protected function configure_dependencies(): void {}

	/** 每個測試前清空寄送任務 */
	public function set_up(): void {
		parent::set_up();
		\wp_set_current_user( $this->factory()->user->create( [ 'role' => 'administrator' ] ) );
		\as_unschedule_all_actions( At::SEND_USERS_HOOK, null, At::AS_GROUP );
		$this->fail_on_call = 0;
		$this->calls        = 0;
	}

	/** 每個測試後清理 */
	public function tear_down(): void {
		\remove_all_filters( 'pre_as_enqueue_async_action' );
		\as_unschedule_all_actions( At::SEND_USERS_HOOK, null, At::AS_GROUP );
		parent::tear_down();
	}

	/**
	 * 產生 N 個假的收件者 ID（不需要真的使用者，寄送在 callback 才發生）
	 *
	 * @param int $count 數量
	 * @return array<int, string>
	 */
	private function fake_user_ids( int $count ): array {
		return array_map( 'strval', range( 100000, 100000 + $count - 1 ) );
	}

	/**
	 * 取得目前 pending 的寄送任務
	 *
	 * @return array<int, \ActionScheduler_Action>
	 */
	private function pending_actions(): array {
		return \as_get_scheduled_actions(
			[
				'hook'     => At::SEND_USERS_HOOK,
				'group'    => At::AS_GROUP,
				'status'   => \ActionScheduler_Store::STATUS_PENDING,
				'per_page' => -1,
			]
		);
	}

	/**
	 * 模擬第 N 批建立失敗（Action Scheduler 3.6+ 的 pre filter，回 0 = 建立失敗）
	 *
	 * @param int|null $pre 前一個 filter 的值
	 * @return int|null
	 */
	public function maybe_fail( $pre ) {
		++$this->calls;
		return $this->calls === $this->fail_on_call ? 0 : $pre;
	}

	/**
	 * @test
	 * @group happy
	 */
	public function test_1819人_拆成多批且每批參數都低於8000字元_涵蓋全部收件者(): void {
		$user_ids   = $this->fake_user_ids( 1819 );
		$action_ids = SendUsersQueue::enqueue( [ '500' ], $user_ids );

		$this->assertCount( (int) ceil( 1819 / SendUsersQueue::BATCH_SIZE ), $action_ids );

		$covered = [];
		foreach ( $this->pending_actions() as $action ) {
			$args = $action->get_args();
			$this->assertLessThan( 8000, strlen( (string) \wp_json_encode( $args ) ), '每批參數必須低於 Action Scheduler 8000 字元上限' );
			$this->assertSame( [ 500 ], $args['email_ids'] );
			$covered = array_merge( $covered, $args['user_ids'] );
		}

		// as_get_scheduled_actions 不保證排序，比對前先排序
		$expected = array_map( 'intval', $user_ids );
		sort( $expected );
		sort( $covered );
		$this->assertSame( $expected, $covered, '所有收件者都要被排進任務，且不重複' );
	}

	/**
	 * @test
	 * @group happy
	 */
	public function test_send_now_少量收件者_維持單一任務與原回應格式(): void {
		$request = new \WP_REST_Request( 'POST', '/power-email/emails/send-now' );
		$request->set_header( 'Content-Type', 'application/json' );
		$request->set_body( (string) \wp_json_encode( [ 'email_ids' => [ '500' ], 'user_ids' => [ '1', '2' ] ] ) );

		$response = EmailApi::instance()->post_emails_send_now_callback( $request );

		$this->assertInstanceOf( \WP_REST_Response::class, $response );
		$data = (array) $response->get_data();
		$this->assertSame( 'send_success', $data['code'] );
		$this->assertIsInt( $data['data']['action_id'] );
		$this->assertGreaterThan( 0, $data['data']['action_id'] );
		$this->assertSame( [ $data['data']['action_id'] ], $data['data']['action_ids'] );
		$this->assertCount( 1, $this->pending_actions() );
	}

	/**
	 * @test
	 * @group error
	 */
	public function test_任一批建立失敗_回WP_Error且已建立的批次全部取消(): void {
		$this->fail_on_call = 3;
		\add_filter( 'pre_as_enqueue_async_action', [ $this, 'maybe_fail' ] );

		$request = new \WP_REST_Request( 'POST', '/power-email/emails/send-now' );
		$request->set_header( 'Content-Type', 'application/json' );
		$request->set_body( (string) \wp_json_encode( [ 'email_ids' => [ '500' ], 'user_ids' => $this->fake_user_ids( 1000 ) ] ) );

		$response = EmailApi::instance()->post_emails_send_now_callback( $request );

		$this->assertInstanceOf( \WP_Error::class, $response, '任務建立失敗不可回 send_success' );
		$this->assertSame( 'send_failed', $response->get_error_code() );
		$this->assertSame( [], $this->pending_actions(), '失敗時不可留下只寄部分收件者的任務' );
	}

	/**
	 * @test
	 * @group error
	 */
	public function test_收件者為空_回400不建立任務(): void {
		$request = new \WP_REST_Request( 'POST', '/power-email/emails/send-now' );
		$request->set_header( 'Content-Type', 'application/json' );
		$request->set_body( (string) \wp_json_encode( [ 'email_ids' => [ '500' ], 'user_ids' => [] ] ) );

		$response = EmailApi::instance()->post_emails_send_now_callback( $request );

		$this->assertInstanceOf( \WP_Error::class, $response );
		$this->assertSame( 400, $response->get_error_data()['status'] ?? null );
		$this->assertSame( [], $this->pending_actions() );
	}

	/**
	 * @test
	 * @group happy
	 */
	public function test_send_schedule_大量收件者_每批都排在指定時間(): void {
		$timestamp = time() + DAY_IN_SECONDS;
		$request   = new \WP_REST_Request( 'POST', '/power-email/emails/send-schedule' );
		$request->set_header( 'Content-Type', 'application/json' );
		$request->set_body(
			(string) \wp_json_encode(
				[
					'email_ids' => [ '500' ],
					'user_ids'  => $this->fake_user_ids( 700 ),
					'timestamp' => $timestamp,
				]
			)
		);

		$response = EmailApi::instance()->post_emails_send_schedule_callback( $request );

		$this->assertInstanceOf( \WP_REST_Response::class, $response );
		$data = (array) $response->get_data();
		$this->assertSame( 'schedule_success', $data['code'] );
		$this->assertCount( 3, $data['data']['action_ids'] );

		foreach ( $this->pending_actions() as $action ) {
			$this->assertSame( $timestamp, $action->get_schedule()->get_date()->getTimestamp() );
		}
	}
}
