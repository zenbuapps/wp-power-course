<?php
/**
 * Email API
 */

declare(strict_types=1);

namespace J7\PowerCourse\PowerEmail\Resources\Email;

use J7\WpUtils\Classes\WP;
use J7\WpUtils\Classes\ApiBase;
use J7\WpUtils\Classes\General;
use J7\PowerCourse\Utils\JsonString;
use J7\PowerCourse\PowerEmail\Resources\Email\CPT as EmailCPT;
use J7\PowerCourse\PowerEmail\Resources\Email\Email as EmailResource;
use J7\PowerCourse\PowerEmail\Resources\Email\Trigger\At;
use J7\PowerCourse\PowerEmail\Resources\Email\Trigger\AtHelper;
use J7\PowerCourse\PowerEmail\Resources\Email\Trigger\SendUsersQueue;
use J7\PowerCourse\PowerEmail\Resources\Email\Replace;
use J7\PowerCourse\PowerEmail\Resources\Email\JsonRepair;
use J7\PowerCourse\PowerEmail\Resources\Email\HtmlSanitizer;

use J7\Powerhouse\Settings\Model\Settings as PowerhouseSettings;


/**
 * Class Api
 */
final class Api extends ApiBase {
	use \J7\WpUtils\Traits\SingletonTrait;

	/**
	 * Namespace
	 *
	 * @var string
	 */
	protected $namespace = 'power-email';

	/**
	 * APIs
	 *
	 * @var array{endpoint:string,method:string,permission_callback: callable|null }[]
	 * - endpoint: string
	 * - method: 'get' | 'post' | 'patch' | 'delete'
	 * - permission_callback : callable
	 */
	protected $apis = [
		[
			'endpoint'            => 'emails',
			'method'              => 'get',
			'permission_callback' => null,
		],
		[
			'endpoint'            => 'emails/(?P<id>\d+)',
			'method'              => 'get',
			'permission_callback' => null,
		],
		[
			'endpoint'            => 'emails',
			'method'              => 'post',
			'permission_callback' => null,
		],
		[
			'endpoint'            => 'emails',
			'method'              => 'delete',
			'permission_callback' => null,
		],
		[
			'endpoint'            => 'emails/send-now',
			'method'              => 'post',
			'permission_callback' => null,
		],
		[
			'endpoint'            => 'emails/send-schedule',
			'method'              => 'post',
			'permission_callback' => null,
		],
		[
			'endpoint'            => 'emails/(?P<id>\d+)',
			'method'              => 'post',
			'permission_callback' => null,
		],
		[
			'endpoint'            => 'emails/(?P<id>\d+)',
			'method'              => 'delete',
			'permission_callback' => null,
		],
		[
			'endpoint'            => 'emails/options',
			'method'              => 'get',
			'permission_callback' => null,
		],
		[
			'endpoint'            => 'emails/scheduled-actions',
			'method'              => 'get',
			'permission_callback' => null,
		],
		[
			'endpoint'            => 'emails/json-health',
			'method'              => 'get',
			'permission_callback' => null,
		],
		[
			'endpoint'            => 'emails/(?P<id>\d+)/repair-json',
			'method'              => 'post',
			'permission_callback' => null,
		],
	];


	/** @var int 排程動作列表每筆最多帶幾位收件者的姓名與 Email */
	private const RECIPIENTS_PREVIEW = 3;

	/**
	 * Copied from ActionScheduler_ListTable
	 *
	 * @var array<int, array{seconds: int, names: array{0: string, 1: string, singular: string, plural: string, context: null, domain: string|null}}>
	 */
	protected static $time_periods = [];

	/** Constructor */
	public function __construct() {
		parent::__construct();
		/** @var array<int, array{seconds: int, names: array{0: string, 1: string, singular: string, plural: string, context: null, domain: string|null}}> $time_periods */
		$time_periods       = [
			[
				'seconds' => YEAR_IN_SECONDS,
				/* translators: %s: amount of time */
				'names'   => _n_noop( '%s year', '%s years', 'woocommerce' ),
			],
			[
				'seconds' => MONTH_IN_SECONDS,
				/* translators: %s: amount of time */
				'names'   => _n_noop( '%s month', '%s months', 'woocommerce' ),
			],
			[
				'seconds' => WEEK_IN_SECONDS,
				/* translators: %s: amount of time */
				'names'   => _n_noop( '%s week', '%s weeks', 'woocommerce' ),
			],
			[
				'seconds' => DAY_IN_SECONDS,
				/* translators: %s: amount of time */
				'names'   => _n_noop( '%s day', '%s days', 'woocommerce' ),
			],
			[
				'seconds' => HOUR_IN_SECONDS,
				/* translators: %s: amount of time */
				'names'   => _n_noop( '%s hour', '%s hours', 'woocommerce' ),
			],
			[
				'seconds' => MINUTE_IN_SECONDS,
				/* translators: %s: amount of time */
				'names'   => _n_noop( '%s minute', '%s minutes', 'woocommerce' ),
			],
			[
				'seconds' => 1,
				/* translators: %s: amount of time */
				'names'   => _n_noop( '%s second', '%s seconds', 'woocommerce' ),
			],
		];
		self::$time_periods = $time_periods;
	}

	/**
	 * Get emails callback
	 *
	 * @param \WP_REST_Request $request Request.
	 *
	 * @return \WP_REST_Response|\WP_Error
	 * @phpstan-ignore-next-line
	 */
	public function get_emails_callback( $request ) { // phpcs:ignore

		// 未來有做篩選器才需要開啟
		$params = $request->get_query_params();
		$params = WP::sanitize_text_field_deep( $params, false );

		$default_args = [
			'post_type'      => EmailCPT::POST_TYPE,
			'posts_per_page' => '20',
			'post_status'    => 'any',
			'fields'         => 'ids',
			'orderby'        => [
				'date' => 'DESC',
				'ID'   => 'DESC',
			],
		];

		// 未來有做篩選器材需要開啟
		$args = \wp_parse_args(
		$params,
		$default_args,
		);

		$results = new \WP_Query( $args );

		$total       = $results->found_posts;
		$total_pages = $results->max_num_pages;

		/** @var array<int> $post_ids */
		$post_ids = $results->posts;

		$emails = array_values(array_map( fn( int $post_id ) => new EmailResource( $post_id, false, true ), $post_ids ));

		$response = new \WP_REST_Response( $emails );

		// set pagination in header
		$response->header( 'X-WP-Total', (string) $total );
		$response->header( 'X-WP-TotalPages', (string) $total_pages );

		return $response;
	}


	/**
	 * Get email callback
	 *
	 * @param \WP_REST_Request $request Request.
	 *
	 * @return \WP_REST_Response|\WP_Error
	 * @phpstan-ignore-next-line
	 */
	public function get_emails_with_id_callback( $request ) { // phpcs:ignore
		$id = $request['id'];

		$email = new EmailResource( (int) $id, true, true );

		$response = new \WP_REST_Response( $email );

		return $response;
	}


	/**
	 * 處理並分離產品資訊
	 *
	 * 根據請求分離產品資訊，並處理描述欄位。
	 *
	 * @param \WP_REST_Request $request 包含產品資訊的請求對象。
	 * @throws \Exception 當找不到商品時拋出異常。.
	 * @return array{data: array<string, mixed>, meta_data: array<string, mixed>} 包含資料和元數據的陣列。
	 */
	private function separator( $request ): array {
		$body_params = $request->get_body_params();

		$body_params = WP::converter( $body_params );

		$skip_keys   = [
			'post_content', // email html 內容
			'post_excerpt', // email json 內容
		];
		/** @var array<string, mixed> $body_params */
		$body_params = WP::sanitize_text_field_deep($body_params, true, $skip_keys);

		// 將 '[]' 轉為 []
		$body_params = General::parse( $body_params );

		[
			'data'      => $data,
			'meta_data' => $meta_data,
		] = WP::separator( $body_params, 'post' );

		return [
			'data'      => $data,
			'meta_data' => $meta_data,
		];
	}

	/**
	 * Post Email callback
	 * 創建電子郵件
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 * @phpstan-ignore-next-line
	 */
	public function post_emails_callback( $request ): \WP_REST_Response|\WP_Error {

		$post_id = \wp_insert_post(
			[
				'post_type'    => EmailCPT::POST_TYPE,
				'post_title'   => __( 'New Email', 'power-course' ),
				'post_content' => '',
				'post_status'  => 'draft',
				'post_author'  => \get_current_user_id(),
				'meta_input'   => [
					'trigger_at' => 'course_granted',
				],
			]
			);

		if (\is_wp_error($post_id)) { // @phpstan-ignore-line
			return $post_id;
		}

		return new \WP_REST_Response(
			[
				'code'    => 'create_success',
				'message' => __( 'Created successfully', 'power-course' ),
				'data'    => [
					'id' => $post_id,
				],
			]
			);
	}

	/**
	 * Patch Email callback
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 * @phpstan-ignore-next-line
	 */
	public function post_emails_with_id_callback( $request ): \WP_REST_Response|\WP_Error {

		[
			'data'      => $data,
			'meta_data' => $meta_data,
		] = $this->separator( $request );

		// post_excerpt = email 編輯器的 JSON 內容（不透明字串）
		// 1. 僅在請求有帶時處理——無條件覆寫會讓「部分更新」（只改主旨/狀態）把整封信內容清成空白
		// 2. 寫入前驗證 JSON 合法性並自癒雙重編碼，非法一律 400 拒存，避免下次讀取 parse error
		if ( \array_key_exists( 'post_excerpt', $data ) ) {
			if ( ! \is_string( $data['post_excerpt'] ) ) {
				return new \WP_Error(
					'invalid_json_content',
					__( 'Content is not valid JSON. Save aborted to prevent data loss.', 'power-course' ),
					[ 'status' => 400 ]
				);
			}
			$normalized = JsonString::normalize( $data['post_excerpt'], true );
			if ( \is_wp_error( $normalized ) ) {
				return $normalized;
			}
			$data['post_excerpt'] = $normalized;
		}

		// 過濾不了的 HTML 要明確拒存：guard 只能維持原內容，使用者會以為存成功了
		if ( \is_string( $data['post_content'] ?? null ) && false !== \has_filter( 'content_save_pre', 'wp_filter_post_kses' ) && null === HtmlSanitizer::sanitize_content( $data['post_content'] ) ) {
			return new \WP_Error(
				'invalid_email_html',
				__( 'The email HTML could not be processed. Save aborted to prevent data loss.', 'power-course' ),
				[ 'status' => 400 ]
			);
		}

		// trigger_at 空值防線：schedule_email() 是以 meta_value = {slug} 查信，
		// 存成空字串等於「這封信永遠不會被排程」，而且畫面上完全看不出異常。
		// 前端已加 required 驗證，但 REST 可被直接呼叫，故在此再擋一次 ——
		// 明確帶了 trigger_at 卻是空的 → 400，而不是靜默寫進去。
		if ( \array_key_exists( 'trigger_at', $meta_data ) ) {
			$trigger_at = \is_string( $meta_data['trigger_at'] ) ? \trim( $meta_data['trigger_at'] ) : '';
			if ( '' === $trigger_at ) {
				return new \WP_Error(
					'invalid_trigger_at',
					__( 'Trigger timing is required. Saving an empty value would silently prevent this email from ever being sent.', 'power-course' ),
					[ 'status' => 400 ]
				);
			}
			// 與 MCP EmailUpdateTool 的 schema enum 對齊：AtHelper::$allowed_slugs 有 9 個，
			// 但其中 order_created / chapter_unfinished / course_removed / update_student
			// 這四個在 Email 這條線上沒有任何觸發點（AtHelper 原始碼自己標了「目前 email 沒有這個 trigger」），
			// 存進去等於另一種「永遠不會寄」的靜默失效。
			if ( ! \in_array( $trigger_at, EmailCPT::SUPPORTED_TRIGGER_SLUGS, true ) ) {
				return new \WP_Error(
					'invalid_trigger_at',
					\sprintf(
						/* translators: 1: 傳入的觸發時機點, 2: 允許的觸發時機點清單 */
						__( 'Invalid trigger timing "%1$s". Allowed values: %2$s', 'power-course' ),
						$trigger_at,
						\implode( ', ', EmailCPT::SUPPORTED_TRIGGER_SLUGS )
					),
					[ 'status' => 400 ]
				);
			}
			$meta_data['trigger_at'] = $trigger_at;
		}

		$data['meta_input'] = $meta_data;
		$data['ID']         = $request['id'];

		/** @var array{ID?: int, post_author?: int, post_date?: string, post_date_gmt?: string, post_content?: string, post_content_filtered?: string, post_title?: string, post_excerpt?: string} $data */
		// wp_update_post 與其內部的 update_post_meta 都預期「已加斜線」的資料（內部會 wp_unslash）
		// REST body params 是乾淨（未加斜線）字串，直接傳入會被咬掉跳脫字元 → 整包 wp_slash 抵銷
		$update_result = \wp_update_post( \wp_slash( $data ) );

		if ( \is_wp_error( $update_result ) ) { // @phpstan-ignore-line
			return $update_result;
		}

		return new \WP_REST_Response(
			[
				'code'    => 'update_success',
				'message' => __( 'Updated successfully', 'power-course' ),
				'data'    => [
					'id' => $update_result,
				],
			]
		);
	}

	/**
	 * 列出內容無法解析的 Email 模板與修復預覽（唯讀）
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response
	 */
	public function get_emails_json_health_callback( $request ): \WP_REST_Response { // phpcs:ignore
		\nocache_headers();

		return new \WP_REST_Response( JsonRepair::scan() );
	}

	/**
	 * 修復單一 Email 模板無法解析的內容（必須帶預覽當下取得的 fingerprint）
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function post_emails_with_id_repair_json_callback( $request ): \WP_REST_Response|\WP_Error {
		\nocache_headers();

		$fingerprint = $request->get_param( 'fingerprint' );
		$result      = JsonRepair::repair( (int) $request['id'], \is_string( $fingerprint ) ? $fingerprint : '' );

		if ( \is_wp_error( $result ) ) {
			return $result;
		}

		return new \WP_REST_Response(
			[
				'code'    => 'repair_success',
				'message' => __( 'Email content repaired', 'power-course' ),
				'data'    => [
					'id' => (string) $request['id'],
				],
			]
		);
	}

	/**
	 * Post Email Send Now callback
	 * 立即發送電子郵件
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function post_emails_send_now_callback( $request ): \WP_REST_Response|\WP_Error {
		$body_params = $request->get_json_params();

		WP::include_required_params( $body_params, [ 'email_ids', 'user_ids' ] );

		$action_ids = self::queue_send_users( $body_params['email_ids'], $body_params['user_ids'], null );
		if ( \is_wp_error( $action_ids ) ) {
			return $action_ids;
		}

		return new \WP_REST_Response(
			[
				'code'    => 'send_success',
				'message' => __( 'Sent successfully', 'power-course' ),
				'data'    => [
					// action_id 保留第一批的 ID 以相容既有呼叫端；action_ids 為全部批次
					'action_id'  => $action_ids[0],
					'action_ids' => $action_ids,
				],
			]
			);
	}



	/**
	 * Post Email Send Schedule callback
	 * 排程發送電子郵件
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function post_emails_send_schedule_callback( $request ): \WP_REST_Response|\WP_Error {
		$body_params = $request->get_json_params();

		WP::include_required_params( $body_params, [ 'email_ids', 'user_ids', 'timestamp' ] );

		$action_ids = self::queue_send_users( $body_params['email_ids'], $body_params['user_ids'], (int) $body_params['timestamp'] );
		if ( \is_wp_error( $action_ids ) ) {
			return $action_ids;
		}

		return new \WP_REST_Response(
			[
				'code'    => 'schedule_success',
				'message' => __( 'Scheduled successfully', 'power-course' ),
				'data'    => [
					// action_id 保留第一批的 ID 以相容既有呼叫端；action_ids 為全部批次
					'action_id'  => $action_ids[0],
					'action_ids' => $action_ids,
				],
			]
			);
	}

	/**
	 * 分批建立寄送任務（Issue #272），失敗時轉成 WP_Error
	 *
	 * @param mixed    $email_ids Email 模板 ID
	 * @param mixed    $user_ids  收件者 user ID
	 * @param int|null $timestamp 排程時間；null = 立即
	 * @return non-empty-array<int, int>|\WP_Error
	 */
	private static function queue_send_users( mixed $email_ids, mixed $user_ids, ?int $timestamp ): array|\WP_Error {
		if ( ! \is_array( $email_ids ) || ! \is_array( $user_ids ) ) {
			return new \WP_Error(
				'send_invalid_params',
				__( 'email_ids and user_ids must both be arrays', 'power-course' ),
				[ 'status' => 400 ]
			);
		}

		try {
			/** @var array<int|string> $email_ids */
			/** @var array<int|string> $user_ids */
			$action_ids = SendUsersQueue::enqueue( $email_ids, $user_ids, $timestamp );
		} catch ( \InvalidArgumentException $e ) {
			return new \WP_Error( 'send_invalid_params', $e->getMessage(), [ 'status' => 400 ] );
		} catch ( \Throwable $th ) {
			return new \WP_Error( 'send_failed', $th->getMessage(), [ 'status' => 500 ] );
		}

		if ( [] === $action_ids ) {
			return new \WP_Error( 'send_failed', __( 'Failed to queue the email sending task. No email was sent.', 'power-course' ), [ 'status' => 500 ] );
		}

		return $action_ids;
	}

	/**
	 * Delete Email callback
	 * 刪除電子郵件
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response
	 * @throws \Exception 當刪除電子郵件失敗時拋出異常
	 */
	public function delete_emails_callback( $request ): \WP_REST_Response {
		$body_params = $request->get_json_params();

		/** @var array<string, mixed> $body_params */
		$body_params = WP::sanitize_text_field_deep( $body_params, false );

		/** @var array<int|string> $ids */
		$ids = (array) ( $body_params['ids'] ?? [] );

		foreach ($ids as $id) {
			$result = \wp_trash_post( (int) $id );
			if (!$result) {
				throw new \Exception(
					sprintf(
					/* translators: %s: 電子郵件 ID */
					__( 'Failed to delete email data #%s', 'power-course' ),
					(string) $id
				)
					);
			}
		}

		return new \WP_REST_Response(
			[
				'code'    => 'delete_success',
				'message' => __( 'Deleted successfully', 'power-course' ),
				'data'    => [
					'ids' => $ids,
				],
			]
		);
	}

	/**
	 * Delete Email callback
	 * 刪除電子郵件
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response
	 */
	public function delete_emails_with_id_callback( $request ): \WP_REST_Response {
		$id = (int) $request['id'];

		\wp_trash_post( $id );

		return new \WP_REST_Response(
			[
				'code'    => 'delete_success',
				'message' => __( 'Deleted successfully', 'power-course' ),
				'data'    => [
					'id' => $id,
				],
			]
		);
	}

	/**
	 * Get Email Options callback
	 * 取得電子郵件選項
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response
	 */
	public function get_emails_options_callback( $request ): \WP_REST_Response {
		return new \WP_REST_Response(
			[
				'enable_manual_send_email' => PowerhouseSettings::instance()->enable_manual_send_email,
				'course_schema'            => Replace\Course::get_localized_schemas(),
				'user_schema'              => Replace\User::get_localized_schemas(),
				'chapter_schema'           => Replace\Chapter::get_localized_schemas(),
				'assignment_schema'        => Replace\Assignment::get_localized_schemas(),
			]
		);
	}

	/**
	 * Get Email Scheduled Actions callback
	 * 取得排程動作
	 *
	 * @see as_get_scheduled_actions in woocommerce 或看 ActionScheduler_ListTable
	 *
	 * @param \WP_REST_Request $request Request.
	 * @return \WP_REST_Response
	 */
	public function get_emails_scheduled_actions_callback( $request ): \WP_REST_Response {

		$url_params = $request->get_query_params();

		$per_page = $url_params['posts_per_page'] ?? 20;
		$paged    = $url_params['paged'] ?? 1;

		$args = [
			'group'    => At::AS_GROUP, // EmailCPT::AS_HOOK,
			'status'   => '', // ActionScheduler_Store::STATUS_COMPLETE or ActionScheduler_Store::STATUS_PENDING.
			'per_page' => $per_page,                  // -1 表示取得所有
			'order'    => 'DESC',
			'offset'   => $per_page * ( $paged - 1 ),
			// 'group' => 'your_group',           // 指定 action group

			// 以下從 ActionScheduler_ListTable 觀察到的
			// 'orderby'  => 'schedule',
			// 'search'   => 'power_email_send_',
		];

		[
			'total_items' => $total_items,
			'per_page'    => $per_page,
			'total_pages' => $total_pages,
			'items'       => $items,
		] = $this->as_get_scheduled_actions( $args );

		$response = new \WP_REST_Response( $items );

		// set pagination in header
		$response->header( 'X-WP-Total', (string) $total_items );
		$response->header( 'X-WP-TotalPages', (string) $total_pages );

		return $response;
	}

	/**
	 * Get Scheduled Actions
	 *
	 * @see ActionScheduler_ListTable prepare_items
	 *
	 * @param array<string, mixed> $args 查詢參數
	 * @param string               $return_format OBJECT | ARRAY_A
	 * @return array{total_items: int, per_page: int, total_pages: int, items: list<array<string, mixed>>}
	 */
	private function as_get_scheduled_actions( $args = [], $return_format = OBJECT ) {
		if ( ! \ActionScheduler::is_initialized( __FUNCTION__ ) ) {
			return [
				'total_items' => 0,
				'per_page'    => 0,
				'total_pages' => 0,
				'items'       => [],
			];
		}

		/** @var \ActionScheduler_DBStore $store */
		$store = \ActionScheduler::store();
		/** @var \ActionScheduler_DBLogger $logger */
		$logger = \ActionScheduler::logger();

		/**
			 * Change query arguments to query for past-due actions.
			 * Past-due actions have the 'pending' status and are in the past.
			 * This is needed because registering 'past-due' as a status is overkill.
			 */
		if ( 'past-due' === $args['status'] ) {
			$args['status'] = \ActionScheduler_Store::STATUS_PENDING;
			$args['date']   = \as_get_datetime_object();
		}

		$items = [];

		$total_items = (int) $store->query_actions( $args, 'count' );

		$status_labels = $store->get_status_labels();

		/** @var array<int, int> $action_ids */
		$action_ids = $store->query_actions( $args );
		foreach ( $action_ids as $action_id ) {
			try {
				$action = $store->fetch_action( $action_id );
			} catch ( \Exception $e ) {
				continue;
			}
			if ( is_a( $action, 'ActionScheduler_NullAction' ) ) {
				continue;
			}

			/**
			 * @var \ActionScheduler_SimpleSchedule $schedule
			 */
			$schedule      = $action->get_schedule();
			$schedule_text = $schedule->get_date()?->format('Y-m-d H:i:s');

			$logs        = $logger->get_logs( $action_id );
			$log_entries = $this->get_log_entries_html( $logs );

			$items[ $action_id ] = [
				'id'                => $action_id,
				'hook'              => $action->get_hook(),
				'status_name'       => $store->get_status( $action_id ),
				'status'            => $status_labels[ $store->get_status( $action_id ) ],
				'args'              => $action->get_args(),
				'group'             => $action->get_group(),
				'log_entries'       => $log_entries,
				'claim_id'          => $store->get_claim_id( $action_id ),
				'recurrence'        => $this->get_recurrence( $action ),
				'schedule'          => $schedule_text,
				// 以下為新增欄位：上面的 schedule / log_entries 是 UTC 時間，對外欄位維持不變，
				// 後台畫面改讀網站時區的版本（Issue #465）。沒有排程時間（立即執行）為空字串
				'schedule_local'    => (string) $schedule->get_date()?->setTimezone( \wp_timezone() )->format( 'Y-m-d H:i:s' ),
				'log_entries_local' => $this->get_log_entries_html( $logs, \wp_timezone() ),
				'log_events'        => self::get_log_events( $logs, \wp_timezone() ),
			];
		}

		$items = $this->with_emails_and_recipients( $items );

		$per_page = (int) $args['per_page'];
		return [
			'total_items' => $total_items,
			'per_page'    => $per_page,
			'total_pages' => (int) ceil( $total_items / max( $per_page, 1 ) ),
			'items'       => array_values( $items ),
		];
	}


	/**
	 * 補上「寄哪封信、寄給誰」（Issue #479）
	 *
	 * 新增 emails / recipients / recipients_total 三個欄位，讓後台不必自己解讀 args：
	 *   - emails：name 為 null 代表信件已刪除（含在垃圾桶）
	 *   - recipients：只帶前 RECIPIENTS_PREVIEW 位，總數看 recipients_total；name 為 null 代表帳號已刪除
	 *
	 * 先收集整頁的 ID 再一次載入快取，避免逐列查詢。
	 *
	 * @param array<int, array<string, mixed>> $items 排程動作
	 * @return array<int, array<string, mixed>>
	 */
	private function with_emails_and_recipients( array $items ): array {
		$targets = \array_map( static fn( array $item ): array => self::get_action_targets( $item['args'] ), $items );

		$all_email_ids = \array_merge( [], ...\array_column( $targets, 'email_ids' ) );
		$preview_ids   = \array_map( static fn( array $target ): array => \array_slice( $target['user_ids'], 0, self::RECIPIENTS_PREVIEW ), $targets );
		\_prime_post_caches( \array_values( \array_unique( $all_email_ids ) ), false, false );
		\cache_users( \array_values( \array_unique( \array_merge( [], ...\array_values( $preview_ids ) ) ) ) );

		foreach ( $items as $action_id => $item ) {
			$item['emails'] = \array_map(
				static function ( int $email_id ): array {
					$post   = \get_post( $email_id );
					$exists = $post instanceof \WP_Post && EmailCPT::POST_TYPE === $post->post_type && 'trash' !== $post->post_status;
					return [
						'id'   => $email_id,
						'name' => $exists ? $post->post_title : null,
					];
				},
				$targets[ $action_id ]['email_ids']
			);

			$item['recipients'] = \array_map(
				static function ( int $user_id ): array {
					$user = \get_userdata( $user_id );
					return [
						'id'    => $user_id,
						'name'  => $user ? $user->display_name : null,
						'email' => $user ? $user->user_email : null,
					];
				},
				$preview_ids[ $action_id ]
			);

			$item['recipients_total'] = \count( $targets[ $action_id ]['user_ids'] );
			$items[ $action_id ]      = $item;
		}

		return $items;
	}

	/**
	 * 從排程參數取出信件與收件者 ID
	 *
	 * 參數有兩種形狀：手動寄送是 [ 'email_ids' => [], 'user_ids' => [] ]，
	 * 自動觸發是 [ [ 'email_id' => 1, 'user_id' => 2, ... ] ]。其他形狀一律視為沒有資料。
	 *
	 * @param mixed $args 排程參數
	 * @return array{email_ids: list<int>, user_ids: list<int>}
	 */
	private static function get_action_targets( $args ): array {
		$args  = \is_array( $args ) ? $args : [];
		$first = \is_array( $args[0] ?? null ) ? $args[0] : [];

		$to_ids = static fn( $ids ): array => \array_values(
			\array_unique(
				\array_filter(
					\array_map(
						static fn( $id ): int => \is_numeric( $id ) ? (int) $id : 0,
						\is_array( $ids ) ? $ids : [ $ids ]
					),
					static fn( int $id ): bool => $id > 0
				)
			)
		);

		return [
			'email_ids' => $to_ids( $args['email_ids'] ?? $first['email_id'] ?? [] ),
			'user_ids'  => $to_ids( $args['user_ids'] ?? $first['user_id'] ?? [] ),
		];
	}

	/**
	 * Returns the recurrence of an action or 'Non-repeating'. The output is human readable.
	 *
	 * @param \ActionScheduler_Action $action Action object.
	 *
	 * @return string
	 */
	protected function get_recurrence( $action ) {
		$schedule = $action->get_schedule();
		if ( $schedule->is_recurring() && method_exists( $schedule, 'get_recurrence' ) ) {
			$recurrence = $schedule->get_recurrence();

			if ( is_numeric( $recurrence ) ) {
				/* translators: %s: time interval */
				return sprintf( __( 'Every %s', 'woocommerce' ), self::human_interval( (int) $recurrence ) );
			} else {
				return (string) $recurrence;
			}
		}

		return __( 'Non-repeating', 'woocommerce' );
	}
	/**
	 * Convert an interval of seconds into a two part human friendly string.
	 *
	 * The WordPress human_time_diff() function only calculates the time difference to one degree, meaning
	 * even if an action is 1 day and 11 hours away, it will display "1 day". This function goes one step
	 * further to display two degrees of accuracy.
	 *
	 * Inspired by the Crontrol::interval() function by Edward Dale: https://wordpress.org/plugins/wp-crontrol/
	 *
	 * @param int $interval A interval in seconds.
	 * @param int $periods_to_include Depth of time periods to include, e.g. for an interval of 70, and $periods_to_include of 2, both minutes and seconds would be included. With a value of 1, only minutes would be included.
	 * @return string A human friendly string representation of the interval.
	 */
	private static function human_interval( $interval, $periods_to_include = 2 ) {

		if ( $interval <= 0 ) {
			return __( 'Now!', 'woocommerce' );
		}

		$output           = '';
		$num_time_periods = count( self::$time_periods );

		for ( $time_period_index = 0, $periods_included = 0, $seconds_remaining = $interval; $time_period_index < $num_time_periods && $seconds_remaining > 0 && $periods_included < $periods_to_include; $time_period_index++ ) {

			$periods_in_interval = (int) floor( $seconds_remaining / self::$time_periods[ $time_period_index ]['seconds'] );

			if ( $periods_in_interval > 0 ) {
				if ( ! empty( $output ) ) {
					$output .= ' ';
				}
				$output            .= sprintf( translate_nooped_plural( self::$time_periods[ $time_period_index ]['names'], $periods_in_interval, 'action-scheduler' ), $periods_in_interval );
				$seconds_remaining -= $periods_in_interval * self::$time_periods[ $time_period_index ]['seconds'];
				++$periods_included;
			}
		}

		return $output;
	}


	/**
	 * Prints the logs entries inline. We do so to avoid loading Javascript and other hacks to show it in a modal.
	 *
	 * @param array<int, \ActionScheduler_LogEntry> $logs Log entries.
	 * @param \DateTimeZone|null                    $timezone 顯示時區，預設 UTC（既有行為）。
	 * @return string
	 */
	public function get_log_entries_html( array $logs, ?\DateTimeZone $timezone = null ) {

		$log_entries_html = '<ol>';

		// 有指定時區時畫面上都是同一個時區，不另外標示時差
		$format   = $timezone ? 'Y-m-d H:i:s' : 'Y-m-d H:i:s O';
		$timezone = $timezone ?? new \DateTimeZone( 'UTC' );

		foreach ( $logs as $log_entry ) {
			$log_entries_html .= $this->get_log_entry_html( $log_entry, $timezone, $format );
		}

		$log_entries_html .= '</ol>';

		return $log_entries_html;
	}

	/**
	 * 把執行紀錄整理成「時間＋事件代碼」，讓列表顯示站長看得懂的結果（Issue #479）
	 *
	 * 原文（含失敗原因）仍完整保留在 log_entries / log_entries_local。
	 *
	 * @param array<int, \ActionScheduler_LogEntry> $logs Log entries.
	 * @param \DateTimeZone                         $timezone 顯示時區.
	 * @return list<array{time: string, event: string}>
	 */
	private static function get_log_events( array $logs, \DateTimeZone $timezone ): array {
		$events = [];
		foreach ( $logs as $log_entry ) {
			$events[] = [
				'time'  => $log_entry->get_date()->setTimezone( $timezone )->format( 'Y-m-d H:i:s' ),
				'event' => self::get_log_event( (string) $log_entry->get_message() ),
			];
		}
		return $events;
	}

	/**
	 * 從 Action Scheduler 的紀錄原文判斷事件代碼
	 *
	 * 紀錄是用寫入當下的網站語言存進資料庫的，所以英文原文與目前語言的譯文都要比對。
	 *
	 * @param string $message 紀錄原文
	 * @return string created | started | complete | failed | canceled | ignored | reset | other（認不出來）
	 */
	private static function get_log_event( string $message ): string {
		// 失敗排最前面：失敗原因是任意文字，不能先被其他事件比對到
		$templates = [
			'failed'   => [
				'action failed via %1$s: %2$s'      => __( 'action failed via %1$s: %2$s', 'woocommerce' ),
				'action failed: %s'                 => __( 'action failed: %s', 'woocommerce' ),
				'action marked as failed after %s seconds. Unknown error occurred. Check server, PHP and database error logs to diagnose cause.' => __( 'action marked as failed after %s seconds. Unknown error occurred. Check server, PHP and database error logs to diagnose cause.', 'woocommerce' ),
				'unexpected shutdown: PHP Fatal error %1$s in %2$s on line %3$s' => __( 'unexpected shutdown: PHP Fatal error %1$s in %2$s on line %3$s', 'woocommerce' ),
				'There was a failure fetching this action: %s' => __( 'There was a failure fetching this action: %s', 'woocommerce' ),
				'There was a failure fetching this action' => __( 'There was a failure fetching this action', 'woocommerce' ),
			],
			'created'  => [
				'action created' => __( 'action created', 'woocommerce' ),
			],
			'started'  => [
				'action started via %s' => __( 'action started via %s', 'woocommerce' ),
				'action started'        => __( 'action started', 'woocommerce' ),
			],
			'complete' => [
				'action complete via %s' => __( 'action complete via %s', 'woocommerce' ),
				'action complete'        => __( 'action complete', 'woocommerce' ),
			],
			'canceled' => [
				'action canceled' => __( 'action canceled', 'woocommerce' ),
			],
			'ignored'  => [
				'action ignored via %s' => __( 'action ignored via %s', 'woocommerce' ),
				'action ignored'        => __( 'action ignored', 'woocommerce' ),
			],
			'reset'    => [
				'action reset' => __( 'action reset', 'woocommerce' ),
			],
		];

		foreach ( $templates as $event => $texts ) {
			foreach ( $texts as $original => $translated ) {
				foreach ( [ $original, $translated ] as $template ) {
					// 佔位符（%s、%1$s）換成任意文字，其餘逐字比對
					$parts = (array) \preg_split( '/%(?:\d+\$)?s/', $template );
					$regex = \implode( '.*', \array_map( static fn( $part ): string => \preg_quote( (string) $part, '/' ), $parts ) );
					if ( 1 === \preg_match( "/^{$regex}$/s", $message ) ) {
						return $event;
					}
				}
			}
		}

		return 'other';
	}

	/**
	 * Prints the logs entries inline. We do so to avoid loading Javascript and other hacks to show it in a modal.
	 *
	 * @param \ActionScheduler_LogEntry $log_entry Log entry object.
	 * @param \DateTimezone             $timezone Timestamp.
	 * @param string                    $format 時間格式.
	 * @return string
	 */
	protected function get_log_entry_html( \ActionScheduler_LogEntry $log_entry, \DateTimezone $timezone, string $format = 'Y-m-d H:i:s O' ) {
		$date = $log_entry->get_date();
		$date->setTimezone( $timezone );
		return sprintf( '<li><strong>%s</strong><br/>%s</li>', esc_html( $date->format( $format ) ), esc_html( $log_entry->get_message() ) );
	}
}
