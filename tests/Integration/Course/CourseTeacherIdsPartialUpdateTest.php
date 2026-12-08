<?php
/**
 * 課程講師指派部分更新 (Issue #319) 整合測試
 *
 * 課程列表的顯示 / 隱藏按鈕只送 catalog_visibility，後端過去會把缺漏的 teacher_ids
 * 當成空陣列，導致每按一次就清掉所有講師。
 *
 * 覆蓋範圍：
 * - 省略 teacher_ids → 既有講師完整保留（含切換 catalog_visibility 來回）
 * - 明確送新清單 → 寫入新清單
 * - 明確送空值（multipart '[]'、陣列 []）→ 清除全部講師
 * - 非陣列值（純字串、空字串）→ 維持舊行為，不變更
 *
 * @group course
 * @group issue-319
 */

declare( strict_types=1 );

namespace Tests\Integration\Course;

use Tests\Integration\TestCase;
use J7\PowerCourse\Api\Course as CourseApi;

/**
 * Class CourseTeacherIdsPartialUpdateTest
 */
class CourseTeacherIdsPartialUpdateTest extends TestCase {

	/** @var int */
	private int $course_id;

	/** @var CourseApi */
	private CourseApi $api;

	/** @var array<int, string> 既有講師 user ID（字串，與 post meta 讀回格式一致） */
	private array $teacher_ids = [];

	protected function configure_dependencies(): void {
		$this->api = CourseApi::instance();
	}

	public function set_up(): void {
		parent::set_up();

		$this->course_id = $this->create_course(
			[
				'post_title' => 'Issue #319 講師部分更新測試',
				'_is_course' => 'yes',
			]
		);

		foreach ( [ 'alice', 'bob', 'carol' ] as $name ) {
			$user_id = $this->factory()->user->create( [ 'user_login' => "teacher_319_{$name}" ] );
			\update_user_meta( $user_id, 'is_teacher', 'yes' );
			$this->teacher_ids[] = (string) $user_id;
		}

		// 預設指派前兩位講師（多筆 meta，一位一筆）
		\add_post_meta( $this->course_id, 'teacher_ids', $this->teacher_ids[0] );
		\add_post_meta( $this->course_id, 'teacher_ids', $this->teacher_ids[1] );
	}

	/**
	 * 透過 REST callback 更新課程（模擬 multipart body params）
	 *
	 * @param array<string, mixed> $body 請求 body
	 * @return \WP_REST_Response|\WP_Error
	 */
	private function update_course_via_api( array $body ) {
		\wp_set_current_user( $this->factory()->user->create( [ 'role' => 'administrator' ] ) );
		$request = new \WP_REST_Request( 'POST', '/power-course/courses/' . $this->course_id );
		$request->set_url_params( [ 'id' => (string) $this->course_id ] );
		$request->set_body_params( $body );
		return $this->api->post_courses_with_id_callback( $request );
	}

	/**
	 * 讀回課程講師（繞過 WC 物件快取，直接讀 post meta）
	 *
	 * @return array<int, string>
	 */
	private function get_saved_teacher_ids(): array {
		\wp_cache_delete( $this->course_id, 'post_meta' );
		$ids = array_map( 'strval', (array) \get_post_meta( $this->course_id, 'teacher_ids', false ) );
		sort( $ids );
		return $ids;
	}

	/**
	 * @param array<int, string> $ids 期望的講師 ID
	 * @return array<int, string>
	 */
	private function sorted( array $ids ): array {
		sort( $ids );
		return $ids;
	}

	/**
	 * @test
	 * @group happy
	 */
	public function test_只送catalog_visibility時保留既有講師(): void {
		$expected = $this->sorted( [ $this->teacher_ids[0], $this->teacher_ids[1] ] );

		$result = $this->update_course_via_api( [ 'catalog_visibility' => 'hidden' ] );
		$this->assertNotInstanceOf( \WP_Error::class, $result );
		$this->assertSame( 'hidden', \wc_get_product( $this->course_id )->get_catalog_visibility() );
		$this->assertSame( $expected, $this->get_saved_teacher_ids(), '顯示 → 隱藏後講師應完整保留' );

		$result = $this->update_course_via_api( [ 'catalog_visibility' => 'visible' ] );
		$this->assertNotInstanceOf( \WP_Error::class, $result );
		$this->assertSame( 'visible', \wc_get_product( $this->course_id )->get_catalog_visibility() );
		$this->assertSame( $expected, $this->get_saved_teacher_ids(), '隱藏 → 顯示後講師應完整保留' );
	}

	/**
	 * @test
	 * @group happy
	 */
	public function test_明確送新清單時寫入新清單(): void {
		$new = [ $this->teacher_ids[1], $this->teacher_ids[2] ];

		$result = $this->update_course_via_api( [ 'teacher_ids' => $new ] );
		$this->assertNotInstanceOf( \WP_Error::class, $result );
		$this->assertSame( $this->sorted( $new ), $this->get_saved_teacher_ids() );
	}

	/**
	 * multipart 前端清空時送的字串 '[]'，separator() 經 General::parse 轉成 []
	 *
	 * @test
	 * @group happy
	 */
	public function test_multipart送字串空陣列時清除全部講師(): void {
		$result = $this->update_course_via_api( [ 'teacher_ids' => '[]' ] );
		$this->assertNotInstanceOf( \WP_Error::class, $result );
		$this->assertSame( [], $this->get_saved_teacher_ids() );
	}

	/**
	 * @test
	 */
	public function test_送空陣列時清除全部講師(): void {
		$result = $this->update_course_via_api( [ 'teacher_ids' => [] ] );
		$this->assertNotInstanceOf( \WP_Error::class, $result );
		$this->assertSame( [], $this->get_saved_teacher_ids() );
	}

	/**
	 * 舊行為：空字串（REST sanitize 後 null 也會變成空字串）不變更既有講師
	 *
	 * @test
	 */
	public function test_送空字串時不變更講師(): void {
		$result = $this->update_course_via_api( [ 'teacher_ids' => '' ] );
		$this->assertNotInstanceOf( \WP_Error::class, $result );
		$this->assertSame(
			$this->sorted( [ $this->teacher_ids[0], $this->teacher_ids[1] ] ),
			$this->get_saved_teacher_ids()
		);
	}

	/**
	 * 舊行為：非陣列字串不變更既有講師
	 *
	 * @test
	 */
	public function test_送非陣列字串時不變更講師(): void {
		$result = $this->update_course_via_api( [ 'teacher_ids' => $this->teacher_ids[2] ] );
		$this->assertNotInstanceOf( \WP_Error::class, $result );
		$this->assertSame(
			$this->sorted( [ $this->teacher_ids[0], $this->teacher_ids[1] ] ),
			$this->get_saved_teacher_ids()
		);
	}

	/**
	 * 只改其他欄位（例如課程名稱）也不應清掉講師
	 *
	 * @test
	 */
	public function test_只更新課程名稱時保留既有講師(): void {
		$result = $this->update_course_via_api( [ 'name' => 'Issue #319 改名' ] );
		$this->assertNotInstanceOf( \WP_Error::class, $result );
		$this->assertSame(
			$this->sorted( [ $this->teacher_ids[0], $this->teacher_ids[1] ] ),
			$this->get_saved_teacher_ids()
		);
	}
}
