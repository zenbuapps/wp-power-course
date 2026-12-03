<?php
/**
 * 章節續播進度的追蹤範圍
 *
 * 回歸背景：課程銷售頁的特色影片 / 試看影片把「商品 ID」當 chapter_id 傳給播放器（用來讀字幕），
 * 前端因此把銷售頁影片當成章節追蹤，對 POST /chapters/{商品ID}/progress 送出注定失敗的請求
 * （未購買 403、管理員 400 invalid_video_type），從銷售頁進教室時錯誤還會出現在教室的 console。
 *
 * 本測試鎖定兩件事：
 * 1. Service::can_track() —— 播放器模板據此輸出 data-track_progress，只有教室章節 + 有權限才是 true
 * 2. API 對非章節 ID 回 404（不再走到 video_type 檢查回 400，也不會因 course_id = 0 讓管理員預覽誤放行）
 *
 * @group chapter-progress
 * @group api
 */

declare( strict_types=1 );

namespace Tests\Integration\ChapterProgress;

use Tests\Integration\TestCase;
use J7\PowerCourse\Plugin;
use J7\PowerCourse\Resources\ChapterProgress\Service\Repository as ChapterProgressRepository;
use J7\PowerCourse\Resources\ChapterProgress\Service\Service as ChapterProgressService;
use J7\PowerCourse\Resources\Course\MetaCRUD as AVLCourseMeta;

/**
 * Class ProgressTrackingScopeTest
 */
final class ProgressTrackingScopeTest extends TestCase {

	/** @var int 課程（商品）ID */
	private int $course_id;

	/** @var int YouTube 章節 ID */
	private int $chapter_id;

	/** @var int 無影片章節 ID */
	private int $chapter_none_id;

	/** @var int 已購買學員 */
	private int $student_id;

	/** @var int 未購買會員 */
	private int $visitor_id;

	/** @var int 管理員 */
	private int $admin_id;

	/**
	 * 初始化依賴
	 */
	protected function configure_dependencies(): void {
		// Service 為靜態方法類別
	}

	/**
	 * 建立課程、章節與三種身分
	 */
	public function set_up(): void {
		parent::set_up();

		$this->course_id = $this->create_course(
			[
				'post_title' => '追蹤範圍測試課',
				'_is_course' => 'yes',
			]
		);
		// 銷售頁特色影片：就是這支影片讓前端把商品 ID 當 chapter_id
		update_post_meta( $this->course_id, 'feature_video', [ 'type' => 'youtube', 'id' => 'feature-id' ] );

		$this->chapter_id = $this->create_chapter( $this->course_id, [ 'post_title' => '有影片的章節' ] );
		update_post_meta( $this->chapter_id, 'chapter_video', [ 'type' => 'youtube', 'id' => 'yt-id' ] );

		$this->chapter_none_id = $this->create_chapter( $this->course_id, [ 'post_title' => '無影片的章節' ] );
		update_post_meta( $this->chapter_none_id, 'chapter_video', [ 'type' => 'none' ] );

		$this->student_id = $this->factory()->user->create( [ 'user_login' => 'scope_student_' . uniqid() ] );
		$this->enroll_user_to_course( $this->student_id, $this->course_id, 0 );

		$this->visitor_id = $this->factory()->user->create( [ 'user_login' => 'scope_visitor_' . uniqid() ] );

		$this->admin_id = $this->factory()->user->create(
			[
				'user_login' => 'scope_admin_' . uniqid(),
				'role'       => 'administrator',
			]
		);
	}

	/**
	 * 清理 chapter_progress 表
	 */
	public function tear_down(): void {
		global $wpdb;
		$table = $wpdb->prefix . Plugin::CHAPTER_PROGRESS_TABLE_NAME;
		$wpdb->query( "DELETE FROM {$table}" ); // phpcs:ignore
		wp_set_current_user( 0 );
		parent::tear_down();
	}

	/**
	 * 以指定身分 POST progress
	 *
	 * @param int $post_id 章節（或商品）ID
	 * @param int $user_id 用戶 ID，0 = 未登入
	 * @return \WP_REST_Response
	 */
	private function post_progress( int $post_id, int $user_id ): \WP_REST_Response {
		wp_set_current_user( $user_id );
		$request = new \WP_REST_Request( 'POST', "/power-course/chapters/{$post_id}/progress" );
		$request->set_body_params( [ 'last_position_seconds' => '42' ] );
		return rest_ensure_response( rest_do_request( $request ) );
	}

	// ========== can_track：銷售頁影片（商品 ID）==========

	/**
	 * @test
	 * @group happy
	 * 銷售頁影片的 chapter_id 是商品 ID，三種身分都不追蹤
	 */
	public function test_商品ID不論身分都不追蹤(): void {
		foreach ( [ 0, $this->visitor_id, $this->student_id, $this->admin_id ] as $user_id ) {
			wp_set_current_user( $user_id );
			$this->assertFalse(
				ChapterProgressService::can_track( $user_id, $this->course_id ),
				"用戶 {$user_id} 在銷售頁影片不應追蹤進度"
			);
		}
	}

	// ========== can_track：教室章節 ==========

	/**
	 * @test
	 * @group happy
	 * 已購買學員在有影片的章節要追蹤
	 */
	public function test_已購買學員追蹤章節(): void {
		wp_set_current_user( $this->student_id );
		$this->assertTrue( ChapterProgressService::can_track( $this->student_id, $this->chapter_id ) );
	}

	/**
	 * @test
	 * @group happy
	 * 管理員預覽（未購買但有 manage_woocommerce）沿用 API 的放行規則
	 */
	public function test_管理員預覽追蹤章節(): void {
		wp_set_current_user( $this->admin_id );
		$this->assertTrue( ChapterProgressService::can_track( $this->admin_id, $this->chapter_id ) );
	}

	/**
	 * @test
	 * @group security
	 * 未登入、未購買、已到期都不追蹤
	 */
	public function test_沒有寫入權限時不追蹤(): void {
		wp_set_current_user( 0 );
		$this->assertFalse( ChapterProgressService::can_track( 0, $this->chapter_id ), '未登入' );

		wp_set_current_user( $this->visitor_id );
		$this->assertFalse( ChapterProgressService::can_track( $this->visitor_id, $this->chapter_id ), '未購買' );

		AVLCourseMeta::update( $this->course_id, $this->student_id, 'expire_date', 1609459200 );
		wp_set_current_user( $this->student_id );
		$this->assertFalse( ChapterProgressService::can_track( $this->student_id, $this->chapter_id ), '已到期' );
	}

	/**
	 * @test
	 * @group edge
	 * 章節影片類型不在白名單（none）時不追蹤
	 */
	public function test_影片類型不在白名單時不追蹤(): void {
		wp_set_current_user( $this->student_id );
		$this->assertFalse( ChapterProgressService::can_track( $this->student_id, $this->chapter_none_id ) );
	}

	/**
	 * @test
	 * @group happy
	 * can_track 為 true 的情境，API 必須能成功寫入（前後端判斷一致）
	 */
	public function test_可追蹤時API寫入成功(): void {
		$response = $this->post_progress( $this->chapter_id, $this->student_id );
		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( 42, ChapterProgressRepository::find( $this->student_id, $this->chapter_id )?->last_position_seconds );
	}

	// ========== API：非章節 ID ==========

	/**
	 * @test
	 * @group error
	 * 對商品 ID 送 progress：已購買學員與管理員都回 404，且不寫入
	 * （修正前：管理員因 course_id = 0 被當成預覽放行，接著回 400 invalid_video_type）
	 */
	public function test_商品ID送progress回404(): void {
		foreach ( [ $this->student_id, $this->admin_id ] as $user_id ) {
			$response = $this->post_progress( $this->course_id, $user_id );
			$this->assertSame( 404, $response->get_status(), "用戶 {$user_id} 應回 404" );
			$this->assertNull( ChapterProgressRepository::find( $user_id, $this->course_id ) );
		}
	}

	/**
	 * @test
	 * @group error
	 * GET 對商品 ID 同樣回 404
	 */
	public function test_商品ID讀取progress回404(): void {
		wp_set_current_user( $this->admin_id );
		$request  = new \WP_REST_Request( 'GET', "/power-course/chapters/{$this->course_id}/progress" );
		$response = rest_ensure_response( rest_do_request( $request ) );
		$this->assertSame( 404, $response->get_status() );
	}

	/**
	 * @test
	 * @group security
	 * 未購買會員對真章節送 progress 仍回 403（沒有放寬寫入權限）
	 */
	public function test_未購買會員對章節送progress仍回403(): void {
		$response = $this->post_progress( $this->chapter_id, $this->visitor_id );
		$this->assertSame( 403, $response->get_status() );
		$this->assertNull( ChapterProgressRepository::find( $this->visitor_id, $this->chapter_id ) );
	}
}
