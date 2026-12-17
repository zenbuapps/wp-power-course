<?php
/**
 * Issue #334：後台存檔不可把 `_elementor_edit_mode` 清成空字串
 *
 * 重現路徑：後台章節管理連續點兩個 Elementor 章節再存檔，第二個章節的表單 hidden 欄位
 * `_elementor_edit_mode` 是空值，經 REST → meta_input 寫回 DB，前台就不套 Elementor 版面。
 *
 * 防線：
 * 1. 章節 / 課程 REST 一律剔除 `_elementor_*` meta（ElementorMeta::strip）
 * 2. 章節 save_post、課程 BEFORE_UPDATE_PRODUCT_META_ACTION 時，若 edit mode 已是空字串就補回 builder
 * 3. 版本升級相容流程修復既有壞資料（只修 editor = elementor、有版面資料、值為空字串者）
 *
 * @group chapter
 * @group elementor
 */

declare( strict_types=1 );

namespace Tests\Integration\Chapter;

use Tests\Integration\TestCase;
use J7\PowerCourse\Api\Course as CourseApi;
use J7\PowerCourse\Resources\Chapter\Core\Api as ChapterApi;
use J7\PowerCourse\Resources\Chapter\Service\Crud as ChapterCrud;
use J7\PowerCourse\Utils\ElementorMeta;

/**
 * Class ElementorEditModeGuardTest
 */
class ElementorEditModeGuardTest extends TestCase {

	/** @var string 有內容的 Elementor 版面資料 */
	private const ELEMENTOR_DATA = '[{"id":"a1b2c3d","elType":"section","settings":[],"elements":[]}]';

	/** @var int 課程 ID */
	private int $course_id;

	protected function configure_dependencies(): void {
		// 不需要額外依賴
	}

	public function set_up(): void {
		parent::set_up();
		\wp_set_current_user( $this->factory()->user->create( [ 'role' => 'administrator' ] ) );
		$this->course_id = $this->create_course(
			[
				'post_title' => 'Issue #334 課程',
				'_is_course' => 'yes',
			]
		);
		\update_post_meta( $this->course_id, '_is_course', 'yes' );
	}

	/**
	 * 建立一個用 Elementor 編輯的章節
	 *
	 * @param string|null $edit_mode `_elementor_edit_mode` 的值；null = 不建立這筆 meta
	 * @param string      $data      `_elementor_data`
	 * @return int 章節 ID
	 */
	private function create_elementor_chapter( ?string $edit_mode = 'builder', string $data = self::ELEMENTOR_DATA ): int {
		$chapter_id = $this->create_chapter( $this->course_id, [ 'post_title' => 'Elementor 章節_' . uniqid() ] );
		\update_post_meta( $chapter_id, 'editor', 'elementor' );
		\update_post_meta( $chapter_id, ElementorMeta::DATA_KEY, \wp_slash( $data ) );
		if ( null !== $edit_mode ) {
			\update_post_meta( $chapter_id, ElementorMeta::EDIT_MODE_KEY, $edit_mode );
		}
		return $chapter_id;
	}

	/**
	 * 直接讀 DB，避開 object cache
	 *
	 * @param int $post_id 文章 ID
	 * @return array<int, string> 所有 `_elementor_edit_mode` 列的值
	 */
	private function get_db_edit_mode_rows( int $post_id ): array {
		global $wpdb;
		// 不用 get_col：wpdb::get_var 會把空字串轉成 null，正好是這裡要分辨的值
		/** @var array<int, array{meta_value: string}> $rows */
		$rows = $wpdb->get_results(
			$wpdb->prepare(
				"SELECT meta_value FROM {$wpdb->postmeta} WHERE post_id = %d AND meta_key = %s ORDER BY meta_id",
				$post_id,
				ElementorMeta::EDIT_MODE_KEY
			),
			ARRAY_A
		);
		return array_map( static fn( array $row ): string => (string) $row['meta_value'], $rows );
	}

	/**
	 * 模擬後台章節表單送出（multipart body params）
	 *
	 * @param int                  $chapter_id 章節 ID
	 * @param array<string, mixed> $body       body
	 * @return \WP_REST_Response|\WP_Error
	 */
	private function update_chapter_via_api( int $chapter_id, array $body ) {
		$request = new \WP_REST_Request( 'POST', '/power-course/chapters/' . $chapter_id );
		$request->set_url_params( [ 'id' => (string) $chapter_id ] );
		$request->set_body_params( $body );
		return ChapterApi::instance()->post_chapters_with_id_callback( $request );
	}

	/**
	 * @test
	 * @group happy
	 * Rule: 章節 REST 帶空的 `_elementor_edit_mode`（#334 的實際 payload）不可清掉 builder
	 */
	public function test_章節REST帶空edit_mode不會清掉builder(): void {
		$chapter_id = $this->create_elementor_chapter();

		$response = $this->update_chapter_via_api(
			$chapter_id,
			[
				'name'                 => '只改標題',
				'editor'               => 'elementor',
				'_elementor_edit_mode' => '',
				'status'               => 'publish',
			]
		);

		$this->assertNotInstanceOf( \WP_Error::class, $response );
		$this->assertSame( [ 'builder' ], $this->get_db_edit_mode_rows( $chapter_id ) );
		$this->assertSame( '只改標題', \get_post( $chapter_id )->post_title ?? null );
	}

	/**
	 * @test
	 * @group security
	 * Rule: 章節 REST 不接受任何 `_elementor_*` meta（不能經由 REST 竄改 Elementor 版面資料）
	 */
	public function test_章節REST不接受任何elementor_meta(): void {
		$chapter_id = $this->create_elementor_chapter();

		$this->update_chapter_via_api(
			$chapter_id,
			[
				'editor'                   => 'elementor',
				'_elementor_data'          => '[]',
				'_elementor_page_settings' => 'x',
			]
		);

		\wp_cache_delete( $chapter_id, 'post_meta' );
		$this->assertSame( self::ELEMENTOR_DATA, \get_post_meta( $chapter_id, ElementorMeta::DATA_KEY, true ) );
		$this->assertFalse( \metadata_exists( 'post', $chapter_id, '_elementor_page_settings' ) );
	}

	/**
	 * @test
	 * @group edge
	 * Rule: 其他路徑（例如直接呼叫 Crud / MCP）寫入空字串時，save_post 會補回 builder
	 */
	public function test_其他路徑寫入空字串會在存檔時補回builder(): void {
		$chapter_id = $this->create_elementor_chapter();

		ChapterCrud::update( $chapter_id, [ 'post_title' => '經 Crud 更新' ], [ ElementorMeta::EDIT_MODE_KEY => '' ] );

		$this->assertSame( [ 'builder' ], $this->get_db_edit_mode_rows( $chapter_id ) );
	}

	/**
	 * @test
	 * @group edge
	 * Rule: 切換成 power-editor 時照舊清掉 Elementor 資料，不會被補回
	 */
	public function test_切換成power_editor仍會清除elementor資料(): void {
		$chapter_id = $this->create_elementor_chapter();

		$this->update_chapter_via_api( $chapter_id, [ 'editor' => 'power-editor' ] );

		\wp_cache_delete( $chapter_id, 'post_meta' );
		$this->assertSame( [], $this->get_db_edit_mode_rows( $chapter_id ) );
		$this->assertFalse( \metadata_exists( 'post', $chapter_id, ElementorMeta::DATA_KEY ) );
	}

	/**
	 * @test
	 * @group edge
	 * Rule: 使用者在 Elementor 裡主動關閉編輯模式（meta 被刪除、不是空字串）時，不會被補回
	 */
	public function test_edit_mode不存在時不補回(): void {
		$chapter_id = $this->create_elementor_chapter( null );

		$this->update_chapter_via_api( $chapter_id, [ 'name' => '改標題', 'editor' => 'elementor' ] );

		$this->assertSame( [], $this->get_db_edit_mode_rows( $chapter_id ) );
	}

	/**
	 * @test
	 * @group edge
	 * Rule: 沒有版面資料（空字串或 `[]`）時不補回，避免用空版面蓋掉 post_content
	 */
	public function test_沒有版面資料時不補回(): void {
		$empty_data_chapter = $this->create_elementor_chapter( '', '' );
		$empty_array_chapter = $this->create_elementor_chapter( '', '[]' );

		$this->assertFalse( ElementorMeta::restore_cleared_edit_mode( $empty_data_chapter ) );
		$this->assertFalse( ElementorMeta::restore_cleared_edit_mode( $empty_array_chapter ) );
		$this->assertSame( [ '' ], $this->get_db_edit_mode_rows( $empty_data_chapter ) );
		$this->assertSame( [ '' ], $this->get_db_edit_mode_rows( $empty_array_chapter ) );
	}

	/**
	 * @test
	 * @group happy
	 * Rule: 升級修復只修「editor = elementor、有版面資料、值為空字串」者，其他資料完全不動
	 */
	public function test_升級修復只修被清空的資料(): void {
		$broken_chapter   = $this->create_elementor_chapter( '' );
		$healthy_chapter  = $this->create_elementor_chapter( 'builder' );
		$no_mode_chapter  = $this->create_elementor_chapter( null );
		$no_data_chapter  = $this->create_elementor_chapter( '', '' );
		$power_chapter_id = $this->create_chapter( $this->course_id, [ 'post_title' => 'Power 章節' ] );
		\update_post_meta( $power_chapter_id, 'editor', 'power-editor' );
		\update_post_meta( $power_chapter_id, ElementorMeta::DATA_KEY, \wp_slash( self::ELEMENTOR_DATA ) );
		\update_post_meta( $power_chapter_id, ElementorMeta::EDIT_MODE_KEY, '' );

		// 課程本身也被清空
		\update_post_meta( $this->course_id, 'editor', 'elementor' );
		\update_post_meta( $this->course_id, ElementorMeta::DATA_KEY, \wp_slash( self::ELEMENTOR_DATA ) );
		\update_post_meta( $this->course_id, ElementorMeta::EDIT_MODE_KEY, '' );

		$restored = ElementorMeta::restore_all_cleared_edit_mode();
		sort( $restored );
		$expected = [ $broken_chapter, $this->course_id ];
		sort( $expected );

		$this->assertSame( $expected, $restored );
		$this->assertSame( [ 'builder' ], $this->get_db_edit_mode_rows( $broken_chapter ) );
		$this->assertSame( [ 'builder' ], $this->get_db_edit_mode_rows( $this->course_id ) );
		$this->assertSame( [ 'builder' ], $this->get_db_edit_mode_rows( $healthy_chapter ) );
		$this->assertSame( [], $this->get_db_edit_mode_rows( $no_mode_chapter ) );
		$this->assertSame( [ '' ], $this->get_db_edit_mode_rows( $no_data_chapter ) );
		$this->assertSame( [ '' ], $this->get_db_edit_mode_rows( $power_chapter_id ) );

		// 可重複執行，第二次沒有東西要修
		$this->assertSame( [], ElementorMeta::restore_all_cleared_edit_mode() );
	}

	/**
	 * @test
	 * @group happy
	 * Rule: 課程 REST 帶空的 `_elementor_edit_mode` 不可清掉 builder；已被清空的課程存檔時補回
	 */
	public function test_課程REST帶空edit_mode不會清掉builder且會補回(): void {
		\update_post_meta( $this->course_id, 'editor', 'elementor' );
		\update_post_meta( $this->course_id, ElementorMeta::DATA_KEY, \wp_slash( self::ELEMENTOR_DATA ) );
		\update_post_meta( $this->course_id, ElementorMeta::EDIT_MODE_KEY, '' );

		$request = new \WP_REST_Request( 'POST', '/power-course/courses/' . $this->course_id );
		$request->set_url_params( [ 'id' => (string) $this->course_id ] );
		$request->set_body_params(
			[
				'name'                 => 'Issue #334 課程（改名）',
				'editor'               => 'elementor',
				'_elementor_edit_mode' => '',
			]
		);
		$response = CourseApi::instance()->post_courses_with_id_callback( $request );

		$this->assertNotInstanceOf( \WP_Error::class, $response );
		$this->assertSame( [ 'builder' ], $this->get_db_edit_mode_rows( $this->course_id ) );
	}

	/**
	 * @test
	 * @group unit
	 * Rule: strip 只移除 `_elementor_` 開頭的 key
	 */
	public function test_strip只移除elementor開頭的key(): void {
		$this->assertSame(
			[
				'editor'        => 'elementor',
				'my_elementor_' => 'keep',
			],
			ElementorMeta::strip(
				[
					'editor'               => 'elementor',
					'_elementor_edit_mode' => '',
					'_elementor_data'      => '[]',
					'my_elementor_'        => 'keep',
				]
			)
		);
	}
}
