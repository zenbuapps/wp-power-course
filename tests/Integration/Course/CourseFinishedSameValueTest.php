<?php
/**
 * 課程完成時間重複寫入同值不可記成失敗（Issue #271 延伸）
 *
 * save_finished_time() 以 truthy 判斷 AVLCourseMeta::update() 的結果，
 * $wpdb->update() 寫入同值時回傳 0，會被記成「課程完成失敗」。
 * 實際情境：同一秒內重複觸發 COURSE_FINISHED_ACTION（例如連點完成最後一章）。
 *
 * @group course
 * @group issue-271
 */

declare( strict_types=1 );

namespace Tests\Integration\Course;

use Tests\Integration\TestCase;
use J7\PowerCourse\Plugin;
use J7\PowerCourse\Resources\Course\LifeCycle;

/**
 * Class CourseFinishedSameValueTest
 */
class CourseFinishedSameValueTest extends TestCase {

	/** @var int 課程 ID */
	private int $course_id;

	/** @var int 學員 ID */
	private int $user_id;

	/** 初始化依賴 */
	protected function configure_dependencies(): void {}

	/** 每個測試前建立資料，並把 wp_date 固定在同一秒 */
	public function set_up(): void {
		parent::set_up();

		$this->course_id = $this->create_course( [ 'post_title' => '完成時間同值測試課' ] );
		$this->user_id   = $this->factory()->user->create( [ 'user_login' => 'finished_same_' . uniqid() ] );
		$this->enroll_user_to_course( $this->user_id, $this->course_id, 0 );

		\add_filter( 'wp_date', [ $this, 'freeze_date' ], 10, 2 );
	}

	/** 每個測試後移除 filter */
	public function tear_down(): void {
		\remove_filter( 'wp_date', [ $this, 'freeze_date' ], 10 );
		parent::tear_down();
	}

	/**
	 * 讓 Y-m-d H:i:s 格式固定回傳同一秒
	 *
	 * @param string $date   日期字串
	 * @param string $format 格式
	 * @return string
	 */
	public function freeze_date( $date, $format ) {
		return 'Y-m-d H:i:s' === $format ? '2026-12-16 10:00:00' : $date;
	}

	/**
	 * 取得最新一筆 log 標題
	 *
	 * @return string
	 */
	private function latest_log_title(): string {
		global $wpdb;
		$table = $wpdb->prefix . Plugin::STUDENT_LOGS_TABLE_NAME;
		return (string) $wpdb->get_var(
			$wpdb->prepare(
				"SELECT title FROM {$table} WHERE user_id = %d AND course_id = %d ORDER BY id DESC LIMIT 1", // phpcs:ignore
				$this->user_id,
				$this->course_id
			)
		);
	}

	/**
	 * @test
	 * @group edge
	 */
	public function test_同一秒重複完成_第二次仍記錄為完成(): void {
		LifeCycle::save_finished_time( $this->course_id, $this->user_id );
		LifeCycle::save_finished_time( $this->course_id, $this->user_id );

		$expected = sprintf(
			/* translators: %d: 課程 ID */
			esc_html__( 'Course #%d completed', 'power-course' ),
			$this->course_id
		);
		$this->assertSame( $expected, $this->latest_log_title(), '同值重寫 finished_at 不可記成完成失敗' );
		$this->assertSame( '2026-12-16 10:00:00', (string) $this->get_course_meta( $this->course_id, $this->user_id, 'finished_at' ) );
	}
}
