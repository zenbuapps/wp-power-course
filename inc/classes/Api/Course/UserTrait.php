<?php
/**
 * Course UserTrait
 * 包含 user, student 相關 callback
 */

declare( strict_types=1 );

namespace J7\PowerCourse\Api\Course;

use J7\WpUtils\Classes\WP;
use J7\PowerCourse\Resources\Course\LifeCycle;
use J7\PowerCourse\Resources\StudentLog\CRUD as StudentLogCRUD;
use J7\PowerCourse\Resources\Course\Service\AddStudent;
use J7\PowerCourse\Utils\Course as CourseUtils;

/**
 * Trait UserTrait
 */
trait UserTrait {

	/**
	 * 取得學員課程紀錄
	 *
	 * @param \WP_REST_Request<array<string, mixed>> $request Request.
	 *
	 * @return \WP_REST_Response
	 * @throws \Exception 缺少 user_id 或 course_id
	 */
	final public function get_courses_student_logs_callback( \WP_REST_Request $request ): \WP_REST_Response { // phpcs:ignore
		$where = $request->get_query_params();
		/** @var array{paged: int, posts_per_page: int, user_id: int, course_id: int} $where */
		$where = WP::sanitize_text_field_deep( $where, false );

		try {
			if (!@$where['user_id'] || !@$where['course_id']) {
				throw new \Exception(__( 'Missing user_id or course_id', 'power-course' ));
			}

			$crud        = StudentLogCRUD::instance();
			$list_result = $crud->get_list($where);

			$response = new \WP_REST_Response($list_result->list);
			$response->header( 'X-WP-Total', (string) $list_result->total );
			$response->header( 'X-WP-TotalPages', (string) $list_result->total_pages );
			$response->header( 'X-WP-CurrentPage', (string) $list_result->current_page );
			$response->header( 'X-WP-PageSize', (string) $list_result->page_size );

			return $response;
		} catch (\Throwable $th) {
			return new \WP_REST_Response(
				[
					'code'    => 'get_student_logs_failed',
					'message' => $th->getMessage(),
				],
				400
			);
		}
	}

	/**
	 * 新增學員
	 *
	 * @param \WP_REST_Request<array{'id': string}> $request Request.
	 *
	 * @return \WP_REST_Response
	 * @throws \Exception 缺少 user_ids 或 course_ids
	 */
	public function post_courses_add_students_callback( \WP_REST_Request $request ):\WP_REST_Response { // phpcs:ignore
		$body_params = $request->get_body_params();
		/** @var array<string, mixed> $body_params */
		$body_params = WP::sanitize_text_field_deep($body_params, false );

		/** @var array<int|string> $user_ids */
		$user_ids    = isset($body_params['user_ids']) && is_array($body_params['user_ids']) ? $body_params['user_ids'] : [];
		/** @var array<int|string> $course_ids */
		$course_ids  = isset($body_params['course_ids']) && is_array($body_params['course_ids']) ? $body_params['course_ids'] : [];
		/** @var int|string $expire_date */
		$expire_date = isset($body_params['expire_date']) ? ( is_int($body_params['expire_date']) ? $body_params['expire_date'] : (string) $body_params['expire_date'] ) : 0;

		try {
			if (empty($user_ids) || empty($course_ids)) {
				throw new \Exception(__( 'Failed to add students, missing user_ids or course_ids', 'power-course' ));
			}

			// 阻擋外部課程新增學員
			foreach ($course_ids as $course_id) {
				if (CourseUtils::is_external_course( (int) $course_id )) {
					return new \WP_REST_Response(
						[
							'code'    => 'external_course_not_allowed',
							'message' => __( 'Cannot add students to external courses', 'power-course' ),
							'data'    => [
								'course_id' => $course_id,
							],
						],
						400
					);
				}
			}

			$add_student = new AddStudent();
			foreach ($course_ids as $course_id) {
				foreach ($user_ids as  $user_id) {
					$add_student->add_item( (int) $user_id, (int) $course_id, $expire_date, null );
				}
			}

			$add_student->do_action();

			return new \WP_REST_Response(
				[
					'code'    => 'add_students_success',
					'message' => __( 'Students added successfully', 'power-course' ),
					'data'    => [
						'user_ids'   => \implode(',', $user_ids),
						'course_ids' => \implode(',', $course_ids),
					],
				],
				200
			);
		} catch (\Throwable $th) {
			return new \WP_REST_Response(
				[
					'code'    => 'add_students_failed',
					'message' => $th->getMessage(),
					'data'    => [
						'user_ids'   => \implode(',', $user_ids),
						'course_ids' => \implode(',', $course_ids),
					],
				],
				400
			);
		}
	}

	/**
	 * 更新學員觀看時間
	 *
	 * @param \WP_REST_Request<array{'id': string}> $request Request.
	 *
	 * @return \WP_REST_Response
	 */
	public function post_courses_update_students_callback( \WP_REST_Request $request ):\WP_REST_Response { // phpcs:ignore
		$body_params = $request->get_body_params();
		/** @var array<string, mixed> $body_params */
		$body_params = WP::sanitize_text_field_deep( $body_params, false );
		/** @var array<int|string> $user_ids */
		$user_ids    = isset($body_params['user_ids']) && is_array($body_params['user_ids']) ? $body_params['user_ids'] : [];
		$timestamp   = (int) ( $body_params['timestamp'] ?? 0 ); // 一般為 10 位數字，如果是0就是無期限 //TODO 可能會跟隨訂閱!?
		/** @var array<int|string> $course_ids */
		$course_ids  = isset($body_params['course_ids']) && is_array($body_params['course_ids']) ? $body_params['course_ids'] : [];

		try {
			foreach ($course_ids as $course_id) {
				foreach ($user_ids as  $user_id) {
					\do_action(LifeCycle::AFTER_UPDATE_STUDENT_FROM_COURSE_ACTION, $user_id, $course_id, $timestamp);
				}
			}

			return new \WP_REST_Response(
				[
					'code'    => 'update_students_success',
					'message' => __( 'Watch duration batch updated successfully', 'power-course' ),
					'data'    => [
						'user_ids'   => \implode(',', $user_ids),
						'course_ids' => \implode(',', $course_ids),
						'timestamp'  => $timestamp,
					],
				],
				200
			);
		} catch (\Throwable $th) {
			return new \WP_REST_Response(
				[
					'code'    => 'update_students_failed',
					'message' => $th->getMessage(),
					'data'    => [
						'user_ids'   => \implode(',', $user_ids),
						'course_ids' => \implode(',', $course_ids),
						'timestamp'  => $timestamp,
					],
				],
				400
			);
		}
	}


	/**
	 * 移除學員
	 *
	 * 接受 form / multipart（既有後台）與 application/json 兩種 body。
	 * user_ids、course_ids 必須都是非空的正整數陣列，否則回 400 且不觸發任何移除動作（Issue #274）；
	 * 以前空集合會讓迴圈執行 0 次卻仍回 remove_students_success。
	 *
	 * @param \WP_REST_Request<array{'id': string}> $request Request.
	 *
	 * @return \WP_REST_Response
	 */
	public function post_courses_remove_students_callback( \WP_REST_Request $request ):\WP_REST_Response { // phpcs:ignore
		$body_params = $request->get_body_params();
		if ( empty( $body_params ) ) {
			// application/json 的內容不會出現在 get_body_params()
			// 沒有 JSON body 時 get_json_params() 實際回傳 null，(array) 轉成空陣列
			$body_params = (array) $request->get_json_params();
		}
		/** @var array<string, mixed> $body_params */
		$body_params = WP::sanitize_text_field_deep( $body_params, false );

		$user_ids   = self::parse_positive_int_ids( $body_params['user_ids'] ?? null );
		$course_ids = self::parse_positive_int_ids( $body_params['course_ids'] ?? null );

		if ( null === $user_ids || null === $course_ids ) {
			return new \WP_REST_Response(
				[
					'code'    => 'remove_students_failed',
					'message' => __( 'Failed to remove students, user_ids and course_ids must be non-empty arrays of positive integers', 'power-course' ),
					'data'    => [
						'user_ids'   => \is_array( $user_ids ) ? \implode( ',', $user_ids ) : '',
						'course_ids' => \is_array( $course_ids ) ? \implode( ',', $course_ids ) : '',
					],
				],
				400
			);
		}

		try {
			foreach ($course_ids as $course_id) {
				foreach ($user_ids as $user_id) {
					\do_action(LifeCycle::AFTER_REMOVE_STUDENT_FROM_COURSE_ACTION, $user_id, $course_id);
				}
			}

			return new \WP_REST_Response(
				[
					'code'    => 'remove_students_success',
					'message' => __( 'Students removed successfully', 'power-course' ),
					'data'    => [
						'user_ids'   => \implode(',', $user_ids),
						'course_ids' => \implode(',', $course_ids),
					],
				],
				200
			);
		} catch (\Throwable $th) {
			return new \WP_REST_Response(
				[
					'code'    => 'remove_students_failed',
					'message' => $th->getMessage(),
					'data'    => [
						'user_ids'   => \implode(',', $user_ids),
						'course_ids' => \implode(',', $course_ids),
					],
				],
				400
			);
		}
	}

	/**
	 * 把 ID 清單解析為正整數陣列（去重、保留順序）
	 *
	 * 不是陣列、空陣列、或任一元素不是正整數（含 0、負數、小數、非數字字串）都回 null，
	 * 讓呼叫端整批拒絕，而不是默默略過部分 ID。
	 *
	 * @param mixed $raw 原始值
	 * @return array<int, int>|null
	 */
	final protected static function parse_positive_int_ids( mixed $raw ): ?array {
		if ( ! \is_array( $raw ) || [] === $raw ) {
			return null;
		}

		$ids = [];
		foreach ( $raw as $value ) {
			if ( \is_int( $value ) ) {
				$id = $value;
			} elseif ( \is_string( $value ) && 1 === \preg_match( '/^\d+$/', $value ) ) {
				$id = (int) $value;
			} else {
				return null;
			}
			if ( $id <= 0 ) {
				return null;
			}
			$ids[ $id ] = $id;
		}

		return \array_values( $ids );
	}
}
