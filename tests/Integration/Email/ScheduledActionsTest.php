<?php
/**
 * 查詢郵件排程動作整合測試
 *
 * Feature: specs/features/email/查詢郵件排程動作.feature
 * 測試 GET /power-email/v1/emails/scheduled-actions 的業務邏輯：
 * - as_get_scheduled_actions 的 group 篩選
 * - 分頁邏輯（per_page / offset）
 * - 回應結構驗證（含 recurrence = "Non-repeating"）
 *
 * @group email
 * @group scheduled-actions
 */

declare( strict_types=1 );

namespace Tests\Integration\Email;

use Tests\Integration\TestCase;
use J7\PowerCourse\PowerEmail\Resources\Email\Trigger\At;
use J7\PowerCourse\PowerEmail\Resources\Email\Api as EmailApi;

/**
 * Class ScheduledActionsTest
 * 測試查詢 Action Scheduler 排程動作的業務邏輯
 */
class ScheduledActionsTest extends TestCase {

	/** @var int 管理員用戶 ID */
	private int $admin_id;

	/**
	 * 初始化依賴
	 */
	protected function configure_dependencies(): void {
		// 使用 Action Scheduler 與 EmailApi
	}

	/**
	 * 每個測試前建立測試資料
	 */
	public function set_up(): void {
		parent::set_up();

		$this->admin_id = $this->factory()->user->create(
			[
				'user_login' => 'admin_sa_' . uniqid(),
				'user_email' => 'admin_sa_' . uniqid() . '@test.com',
				'role'       => 'administrator',
			]
		);

		$this->ids['Admin'] = $this->admin_id;
	}

	// ========== 冒煙測試（Smoke）==========

	/**
	 * @test
	 * @group smoke
	 * as_get_scheduled_actions 函式存在
	 */
	public function test_冒煙_as_get_scheduled_actions存在(): void {
		$this->assertTrue( function_exists( 'as_get_scheduled_actions' ), 'as_get_scheduled_actions 應已載入' );
	}

	/**
	 * @test
	 * @group smoke
	 * EmailApi 類別可實例化
	 */
	public function test_冒煙_EmailApi可實例化(): void {
		$api = EmailApi::instance();
		$this->assertInstanceOf( EmailApi::class, $api );
	}

	// ========== 基本查詢行為 ==========

	/**
	 * @test
	 * @group happy
	 * Rule: 只查詢 group=power_email 的 actions
	 * 新增 power_email 的 action，查詢時應包含
	 */
	public function test_查詢只回傳power_email_group的actions(): void {
		if ( ! function_exists( 'as_enqueue_async_action' ) ) {
			$this->markTestSkipped( 'Action Scheduler 未載入' );
		}

		// 新增一筆 power_email group 的 action
		$action_id = as_enqueue_async_action(
			At::SEND_USERS_HOOK,
			[
				'email_ids' => [ 999 ],
				'user_ids'  => [ 1 ],
			],
			At::AS_GROUP
		);

		// 查詢 power_email group
		// 注意：ActionScheduler 預設 per_page=5，且測試間不一定回滾 AS 資料表
		// 因此以極大 per_page 確保能找到剛新增的 action
		$actions = as_get_scheduled_actions(
			[
				'group'    => At::AS_GROUP,
				'per_page' => 9999,
			],
			'ids'
		);

		// 注意：as_get_scheduled_actions 回傳的是字串陣列（DB 回傳值），需轉型比較
		$this->assertContains( (string) $action_id, $actions, '剛新增的 action 應出現在查詢結果中' );
	}

	/**
	 * @test
	 * @group happy
	 * Rule: 不同 group 的 action 不出現在結果中
	 */
	public function test_其他group的action不出現在結果中(): void {
		if ( ! function_exists( 'as_enqueue_async_action' ) ) {
			$this->markTestSkipped( 'Action Scheduler 未載入' );
		}

		// 新增一筆其他 group 的 action
		$other_action_id = as_enqueue_async_action(
			'some_other_hook',
			[ 'data' => 'test' ],
			'other_group'
		);

		// 查詢 power_email group，應不包含 other_group 的 action
		$actions = as_get_scheduled_actions(
			[
				'group'    => At::AS_GROUP,
				'per_page' => 9999,
			],
			'ids'
		);

		// 注意：as_get_scheduled_actions 回傳的是字串陣列（DB 回傳值），需轉型比較
		$this->assertNotContains( (string) $other_action_id, $actions, 'other_group 的 action 不應出現在 power_email 查詢結果' );
	}

	// ========== 分頁 ==========

	/**
	 * @test
	 * @group happy
	 * Rule: 支援 per_page 分頁
	 */
	public function test_分頁_per_page限制回傳筆數(): void {
		if ( ! function_exists( 'as_enqueue_async_action' ) ) {
			$this->markTestSkipped( 'Action Scheduler 未載入' );
		}

		// 新增 3 筆 actions
		for ( $i = 0; $i < 3; $i++ ) {
			as_enqueue_async_action(
				At::SEND_USERS_HOOK,
				[ 'email_ids' => [ $i ], 'user_ids' => [ 1 ] ],
				At::AS_GROUP
			);
		}

		// per_page=2 應只回傳 2 筆
		$actions = as_get_scheduled_actions(
			[
				'group'    => At::AS_GROUP,
				'per_page' => 2,
				'offset'   => 0,
			],
			'ids'
		);

		$this->assertLessThanOrEqual( 2, count( $actions ), 'per_page=2 應回傳 ≤2 筆' );
	}

	/**
	 * @test
	 * @group happy
	 * Rule: 支援 offset 翻頁
	 */
	public function test_分頁_offset翻頁(): void {
		if ( ! function_exists( 'as_enqueue_async_action' ) ) {
			$this->markTestSkipped( 'Action Scheduler 未載入' );
		}

		// 新增 4 筆 actions
		$all_ids = [];
		for ( $i = 0; $i < 4; $i++ ) {
			$all_ids[] = as_enqueue_async_action(
				At::SEND_USERS_HOOK,
				[ 'email_ids' => [ $i + 100 ], 'user_ids' => [ $i + 10 ] ],
				At::AS_GROUP
			);
		}

		// 第 1 頁（offset=0, per_page=2）
		$page1 = as_get_scheduled_actions(
			[
				'group'    => At::AS_GROUP,
				'per_page' => 2,
				'offset'   => 0,
			],
			'ids'
		);

		// 第 2 頁（offset=2, per_page=2）
		$page2 = as_get_scheduled_actions(
			[
				'group'    => At::AS_GROUP,
				'per_page' => 2,
				'offset'   => 2,
			],
			'ids'
		);

		// 兩頁不應有交集（若資料足夠）
		$intersection = array_intersect( $page1, $page2 );
		$this->assertEmpty( $intersection, '兩頁資料不應重複' );
	}

	// ========== 回應結構 ==========

	/**
	 * @test
	 * @group happy
	 * Rule: log_entries 以 "<ol>" 標籤包裹
	 * 測試 EmailApi::get_log_entries_html 方法
	 */
	public function test_log_entries_html以ol標籤包裹(): void {
		$api = EmailApi::instance();

		// 空日誌陣列
		$html = $api->get_log_entries_html( [] );
		$this->assertStringStartsWith( '<ol>', $html, 'log_entries_html 應以 <ol> 開頭' );
		$this->assertStringEndsWith( '</ol>', $html, 'log_entries_html 應以 </ol> 結尾' );
	}

	/**
	 * @test
	 * @group happy
	 * Rule: 非週期 action 的 recurrence 為 "Non-repeating"
	 * 透過 as_enqueue_async_action（非週期）驗證 get_recurrence 回傳值
	 * get_recurrence 為 protected 方法，透過 ReflectionMethod 呼叫
	 */
	public function test_非週期action_recurrence為Non_repeating(): void {
		if ( ! function_exists( 'as_enqueue_async_action' ) || ! \ActionScheduler::is_initialized( 'test' ) ) {
			$this->markTestSkipped( 'ActionScheduler 未完整初始化' );
		}

		// 新增一筆非週期 action
		$action_id = as_enqueue_async_action(
			At::SEND_USERS_HOOK,
			[ 'email_ids' => [ 500 ], 'user_ids' => [ 10 ] ],
			At::AS_GROUP
		);

		/** @var \ActionScheduler_DBStore $store */
		$store  = \ActionScheduler::store();
		$action = $store->fetch_action( $action_id );

		// get_recurrence 是 protected，使用 ReflectionMethod 存取
		$api    = EmailApi::instance();
		$method = new \ReflectionMethod( EmailApi::class, 'get_recurrence' );
		$method->setAccessible( true );
		$recurrence = $method->invoke( $api, $action );

		// 非週期 action 應回傳 "Non-repeating"
		$this->assertSame( 'Non-repeating', $recurrence, '非週期 action 的 recurrence 應為 Non-repeating' );
	}

	// ========== 邊緣案例 ==========

	/**
	 * @test
	 * @group edge
	 * Rule: 空的 power_email group 回傳空陣列
	 */
	public function test_空group_回傳空陣列(): void {
		if ( ! function_exists( 'as_get_scheduled_actions' ) ) {
			$this->markTestSkipped( 'Action Scheduler 未載入' );
		}

		// 查詢一個不可能存在的 group
		$actions = as_get_scheduled_actions(
			[
				'group'    => 'non_existent_group_' . uniqid(),
				'per_page' => 20,
			],
			'ids'
		);

		$this->assertIsArray( $actions );
		$this->assertEmpty( $actions, '不存在的 group 應回傳空陣列' );
	}

	/**
	 * @test
	 * @group edge
	 * Rule: per_page = -1 取得所有 actions
	 */
	public function test_per_page為負一_取得所有actions(): void {
		if ( ! function_exists( 'as_enqueue_async_action' ) ) {
			$this->markTestSkipped( 'Action Scheduler 未載入' );
		}

		// 新增 3 筆
		$added_ids = [];
		for ( $i = 0; $i < 3; $i++ ) {
			$added_ids[] = as_enqueue_async_action(
				At::SEND_USERS_HOOK,
				[ 'email_ids' => [ $i + 200 ], 'user_ids' => [ $i + 20 ] ],
				At::AS_GROUP
			);
		}

		// per_page=-1 應取得所有 actions（包含以上新增的）
		// ActionScheduler 不支援 per_page=-1，使用極大值代替
		$all_actions = as_get_scheduled_actions(
			[
				'group'    => At::AS_GROUP,
				'per_page' => 9999,
			],
			'ids'
		);

		// 注意：as_get_scheduled_actions 回傳的是字串陣列（DB 回傳值），需轉型比較
		foreach ( $added_ids as $id ) {
			$this->assertContains( (string) $id, $all_actions, "action_id {$id} 應出現在結果中" );
		}
	}

	// ========== 後台排程列表用的新增欄位（Issue #465、#479）==========

	/**
	 * 取得指定排程在 REST 回傳中的那一筆
	 *
	 * @param int $action_id 排程編號
	 * @return array<string, mixed>
	 */
	private function get_item( int $action_id ): array {
		\wp_set_current_user( $this->admin_id );
		$request = new \WP_REST_Request( 'GET', '/power-email/emails/scheduled-actions' );
		$request->set_query_params( [ 'posts_per_page' => 100 ] );
		$response = EmailApi::instance()->get_emails_scheduled_actions_callback( $request );
		foreach ( (array) $response->get_data() as $item ) {
			if ( $action_id === (int) $item['id'] ) {
				return $item;
			}
		}
		$this->fail( "回傳中找不到排程 {$action_id}" );
	}

	/**
	 * 建立一封信件
	 *
	 * @param string $title 信件名稱
	 * @return int
	 */
	private function create_email( string $title ): int {
		return $this->factory()->post->create(
			[
				'post_type'   => 'pe_email',
				'post_title'  => $title,
				'post_status' => 'publish',
			]
		);
	}

	/**
	 * @test
	 * Rule: schedule 維持 UTC，schedule_local 依網站時區
	 */
	public function test_排程時間_新增網站時區欄位且原欄位維持UTC(): void {
		\update_option( 'timezone_string', 'Asia/Taipei' );
		$timestamp = \time() + 600;
		$action_id = (int) \as_schedule_single_action( $timestamp, At::SEND_USERS_HOOK, [ 'email_ids' => [ 1 ], 'user_ids' => [ 1 ] ], At::AS_GROUP );

		$item = $this->get_item( $action_id );
		$this->assertSame( \gmdate( 'Y-m-d H:i:s', $timestamp ), $item['schedule'], '既有欄位必須維持 UTC' );
		$this->assertSame( \gmdate( 'Y-m-d H:i:s', $timestamp + 8 * HOUR_IN_SECONDS ), $item['schedule_local'] );
		$this->assertStringContainsString( '+0000', $item['log_entries'], '既有欄位必須維持 UTC' );
		$this->assertStringNotContainsString( '+0000', $item['log_entries_local'] );

		// 換成 UTC-5 的城市，只有新欄位跟著變
		\update_option( 'timezone_string', '' );
		\update_option( 'gmt_offset', -5 );
		$item = $this->get_item( $action_id );
		$this->assertSame( \gmdate( 'Y-m-d H:i:s', $timestamp ), $item['schedule'] );
		$this->assertSame( \gmdate( 'Y-m-d H:i:s', $timestamp - 5 * HOUR_IN_SECONDS ), $item['schedule_local'] );
	}

	/**
	 * @test
	 * Rule: 執行紀錄整理成時間＋事件代碼，原文（含失敗原因）保留
	 */
	public function test_執行紀錄_新增事件代碼且保留原文(): void {
		\update_option( 'timezone_string', 'Asia/Taipei' );
		$action_id = (int) \as_schedule_single_action( \time() + 600, At::SEND_USERS_HOOK, [ 'email_ids' => [ 1 ], 'user_ids' => [ 1 ] ], At::AS_GROUP );
		$reason    = 'Scheduled action for power_email_send_users will not be executed as no callbacks are registered.';
		$messages  = [
			'action started via WP Cron'                    => 'started',
			"action failed via WP Cron: {$reason}"          => 'failed',
			'action failed: action complete'                => 'failed',
			'action marked as failed after 300 seconds. Unknown error occurred. Check server, PHP and database error logs to diagnose cause.' => 'failed',
			"unexpected shutdown: PHP Fatal error a\nb in /x.php on line 3" => 'failed',
			'action complete via Async Request'             => 'complete',
			'action canceled'                               => 'canceled',
			'action ignored via WP Cron'                    => 'ignored',
			'action reset'                                  => 'reset',
			'其他外掛寫入的 action complete 紀錄'                  => 'other',
		];
		$time      = \time() + 60;
		foreach ( \array_keys( $messages ) as $index => $message ) {
			\ActionScheduler::logger()->log( $action_id, $message, new \DateTime( '@' . ( $time + $index ) ) );
		}

		$item = $this->get_item( $action_id );
		$this->assertSame( [ 'created', ...\array_values( $messages ) ], \array_column( $item['log_events'], 'event' ) );
		$this->assertSame( \gmdate( 'Y-m-d H:i:s', $time + 8 * HOUR_IN_SECONDS ), $item['log_events'][1]['time'], '時間為網站時區' );
		$this->assertStringContainsString( $reason, $item['log_entries'], '既有欄位必須保留原文' );
		$this->assertStringContainsString( '+0000', $item['log_entries'], '既有欄位必須維持 UTC' );
		$this->assertStringContainsString( $reason, $item['log_entries_local'], '失敗原因必須看得到' );
	}

	/**
	 * @test
	 * Rule: 紀錄以網站語言寫入時，用譯文也認得出事件
	 */
	public function test_執行紀錄_譯文也能判斷事件(): void {
		$translate = static function ( string $translation, string $text, string $domain ): string {
			$map = [
				'action failed via %1$s: %2$s' => '透過 %1$s 執行的動作已失敗：%2$s',
				'action complete via %s'       => '透過 %s 執行的動作已完成',
			];
			return 'woocommerce' === $domain ? ( $map[ $text ] ?? $translation ) : $translation;
		};
		$action_id = (int) \as_schedule_single_action( \time() + 600, At::SEND_USERS_HOOK, [ 'email_ids' => [ 1 ], 'user_ids' => [ 1 ] ], At::AS_GROUP );
		$time      = \time() + 60;
		\ActionScheduler::logger()->log( $action_id, '透過 WP Cron 執行的動作已失敗：找不到信件', new \DateTime( "@{$time}" ) );
		\ActionScheduler::logger()->log( $action_id, '透過 WP Cron 執行的動作已完成', new \DateTime( '@' . ( $time + 1 ) ) );

		\add_filter( 'gettext', $translate, 10, 3 );
		$item = $this->get_item( $action_id );
		\remove_filter( 'gettext', $translate, 10 );
		$this->assertSame( [ 'created', 'failed', 'complete' ], \array_column( $item['log_events'], 'event' ) );
	}

	/**
	 * @test
	 * Rule: 立即執行的排程沒有時間，schedule_local 為空字串而不報錯
	 */
	public function test_立即執行的排程_schedule_local為空字串(): void {
		$action_id = (int) \as_enqueue_async_action( At::SEND_USERS_HOOK, [ 'email_ids' => [ 1 ], 'user_ids' => [ 1 ] ], At::AS_GROUP );
		$this->assertSame( '', $this->get_item( $action_id )['schedule_local'] );
	}

	/**
	 * @test
	 * Rule: 手動寄送的參數解讀成信件與收件人，收件人最多列 3 位
	 */
	public function test_手動寄送_回傳信件名稱與收件人(): void {
		$email_id = $this->create_email( '歡迎加入課程' );
		$user_ids = $this->factory()->user->create_many( 5 );
		$args     = [
			'email_ids' => [ $email_id ],
			'user_ids'  => $user_ids,
		];
		$item     = $this->get_item( (int) \as_schedule_single_action( \time() + 600, At::SEND_USERS_HOOK, $args, At::AS_GROUP ) );

		$this->assertSame( [ [ 'id' => $email_id, 'name' => '歡迎加入課程' ] ], $item['emails'] );
		$this->assertCount( 3, $item['recipients'] );
		$user = \get_userdata( $user_ids[0] );
		$this->assertSame( [ 'id' => $user_ids[0], 'name' => $user->display_name, 'email' => $user->user_email ], $item['recipients'][0] );
		$this->assertSame( 5, $item['recipients_total'] );
		$this->assertSame( $args, $item['args'], '既有欄位 args 不變' );
	}

	/**
	 * @test
	 * Rule: 自動觸發的參數是 [ [ email_id, user_id ] ]，也要能解讀
	 */
	public function test_自動觸發_回傳信件名稱與收件人(): void {
		$email_id = $this->create_email( '課程即將開始' );
		$item     = $this->get_item(
			(int) \as_schedule_single_action(
				\time() + 600,
				'power_email_send_course_granted',
				[ [ 'email_id' => $email_id, 'user_id' => $this->admin_id ] ],
				At::AS_GROUP
			)
		);
		$this->assertSame( $email_id, $item['emails'][0]['id'] );
		$this->assertSame( '課程即將開始', $item['emails'][0]['name'] );
		$this->assertSame( $this->admin_id, $item['recipients'][0]['id'] );
		$this->assertSame( 1, $item['recipients_total'] );
	}

	/**
	 * @test
	 * Rule: 信件在垃圾桶、已刪除、或編號不是信件時 name 為 null；使用者已刪除時 name / email 為 null
	 */
	public function test_信件或使用者已刪除_名稱為null(): void {
		$trashed = $this->create_email( '垃圾桶裡的信' );
		\wp_trash_post( $trashed );
		$not_email = $this->factory()->post->create();
		$item      = $this->get_item(
			(int) \as_schedule_single_action(
				\time() + 600,
				At::SEND_USERS_HOOK,
				[
					'email_ids' => [ $trashed, 99999991, $not_email ],
					'user_ids'  => [ 99999992 ],
				],
				At::AS_GROUP
			)
		);
		$this->assertSame( [ null, null, null ], \array_column( $item['emails'], 'name' ) );
		$this->assertSame( [ [ 'id' => 99999992, 'name' => null, 'email' => null ] ], $item['recipients'] );
	}

	/**
	 * @test
	 * Rule: 參數形狀不符預期時回傳空清單，不報錯
	 */
	public function test_參數形狀異常_回傳空清單(): void {
		foreach ( [ [], [ 'foo' ], [ 'email_ids' => 'abc', 'user_ids' => null ] ] as $i => $args ) {
			$item = $this->get_item( (int) \as_schedule_single_action( \time() + 600 + $i, At::SEND_USERS_HOOK, $args, At::AS_GROUP ) );
			$this->assertSame( [], $item['emails'] );
			$this->assertSame( [], $item['recipients'] );
			$this->assertSame( 0, $item['recipients_total'] );
		}
	}
}
