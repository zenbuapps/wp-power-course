<?php

declare(strict_types=1);

namespace J7\PowerCourse\Compatibility;

use J7\PowerCourse\Plugin;
use J7\PowerCourse\AbstractTable;
use J7\PowerCourse\Resources\Settings\Model\Settings;
use J7\Powerhouse\Settings\Model\Settings as PowerhouseSettings;
use J7\WpUtils\Classes\General;
use J7\PowerCourse\Utils\ElementorMeta;


/** Class Compatibility 不同版本間的相容性設定  */
final class Compatibility {

	use \J7\WpUtils\Traits\SingletonTrait;

	const AS_COMPATIBILITY_ACTION = 'pc_compatibility_action_scheduler';

	/**
	 * 不處理的設定：migration_settings() 會略過（Issue #510）
	 *
	 * 設定搬移每次更新都會執行，並且會刪除和設定同名的獨立選項。
	 * comment_moderation 是 1.8.17 才新增的設定，沒有舊選項要搬，而且和 WordPress 核心選項
	 * 「設定 → 討論 → 留言必須經過人工審核」同名，處理它會清掉站長的 WordPress 設定。
	 * 之後新增的設定如果和其他選項同名，也要加在這裡。
	 */
	const MIGRATION_EXCLUDED_SETTINGS = [ 'comment_moderation' ];

	/** Constructor */
	public function __construct() {
		$scheduled_version = \get_option('pc_compatibility_action_scheduled');
		if ($scheduled_version === Plugin::$version) {
			return;
		}

		\delete_option('pc_compatibility_action_scheduled');

		// 升級成功後執行
		\add_action('upgrader_process_complete', [ __CLASS__, 'compatibility' ]);

		// 排程只執行一次的兼容設定
		\add_action('init', [ __CLASS__, 'compatibility_action_scheduler' ]);
		\add_action(self::AS_COMPATIBILITY_ACTION, [ __CLASS__, 'compatibility' ]);
	}


	/**
	 * 排程只執行一次的兼容設定
	 *
	 * @return void
	 */
	public static function compatibility_action_scheduler(): void {
		\as_enqueue_async_action(self::AS_COMPATIBILITY_ACTION, []);
	}


	/**
	 * 執行排程
	 *
	 * @return void
	 */
	public static function compatibility(): void {

		self::add_post_meta_to_course_product();
		/**
		 * ============== START 相容性代碼 ==============
		 */

		// 判斷是否已經有 wp_pc_avl_chaptermeta 這張 table，沒有就建立
		AbstractTable::create_chapter_table();

		// 判斷是否已經有 wp_pc_email_records 這張 table，沒有就建立
		AbstractTable::create_email_records_table();

		// 判斷是否已經有 wp_pc_student_logs 這張 table，沒有就建立
		AbstractTable::create_student_logs_table();

		// 判斷是否已經有 wp_pc_chapter_progress 這張 table，沒有就建立
		AbstractTable::create_chapter_progress_table();

		// 0.8.0 之後使用新的章節結構
		Chapter::migrate_chapter_to_new_structure();
		// 儲存章節使用的編輯器
		Chapter::set_editor_meta_to_chapter();
		Course::set_editor_meta_to_course();

		BundleProduct::set_catalog_visibility_to_hidden();

		// Issue #334：修復被後台存檔清成空字串的 `_elementor_edit_mode`（只修 editor = elementor 且有版面資料者，可重複執行）
		$restored_elementor_ids = ElementorMeta::restore_all_cleared_edit_mode();
		if ( $restored_elementor_ids ) {
			\J7\WpUtils\Classes\WC::log( $restored_elementor_ids, 'Compatibility: restore _elementor_edit_mode (#334)' );
		}

		$previous_version = (string) \get_option('pc_compatibility_action_scheduled', '0.0.1');
		// 0.9.0 之前版本
		if (version_compare($previous_version, '0.9.0', '<=')) {
			self::migration_bunny_settings();
		}

		// 0.10.0 之後使用新的設定
		if (version_compare($previous_version, '0.10.0', '<=')) {
			self::migration_settings();
		}

		// 0.11.0 之後要對  {$prefix}_pc_email_records table 新增 identifier 欄位
		if (version_compare($previous_version, '0.11.0', '<=')) {
			self::extend_email_records_table_identifier_column();
		}

		/**
		 * ============== END 相容性代碼 ==============
		 */

		// ❗不要刪除此行，註記已經執行過相容設定
		\update_option('pc_compatibility_action_scheduled', Plugin::$version);
		\wp_cache_flush();
		Plugin::logger(
			sprintf(
				/* translators: %s: 外掛版本號 */
				__( '%s compatibility setup completed', 'power-course' ),
				Plugin::$version
			),
			'info'
		);
	}


	/**
	 * 將 bunny_settings 從 option 個別欄位轉移到 option 的 powerhouse_settings array 底下
	 *
	 * @return void
	 */
	private static function migration_bunny_settings(): void {
		$bunny_library_id     = \get_option('bunny_library_id');
		$bunny_cdn_hostname   = \get_option('bunny_cdn_hostname');
		$bunny_stream_api_key = \get_option('bunny_stream_api_key');

		if (!$bunny_library_id && !$bunny_cdn_hostname && !$bunny_stream_api_key) {
			return;
		}

		$powerhouse_settings                         = PowerhouseSettings::instance()->to_array();
		$powerhouse_settings['bunny_library_id']     = $bunny_library_id;
		$powerhouse_settings['bunny_cdn_hostname']   = $bunny_cdn_hostname;
		$powerhouse_settings['bunny_stream_api_key'] = $bunny_stream_api_key;

		PowerhouseSettings::instance()->partial_update($powerhouse_settings);

		\delete_option('bunny_library_id');
		\delete_option('bunny_cdn_hostname');
		\delete_option('bunny_stream_api_key');
	}


	/**
	 * Add Post Meta To Course Product
	 * 把每個商品都標示，是否為課程商品
	 *
	 * @return void
	 */
	public static function add_post_meta_to_course_product(): void {
		$args = [
			'post_type'      => 'product',
			'posts_per_page' => -1,
			'fields'         => 'ids',
			'meta_query'     => [
				[
					'key'     => '_is_course',
					'compare' => 'NOT EXISTS',
				],
			],
		];

		$ids = \get_posts($args);

		foreach ($ids as $id) {
			\add_post_meta($id, '_is_course', 'no');
		}
	}


	/**
	 * 將設定從 option 轉移到 power_course_settings 這個 option_name 底下
	 *
	 * @return void
	 */
	private static function migration_settings(): void {
		$settings = Settings::instance();
		$stored   = \get_option( Settings::SETTINGS_OPTION_NAME );
		$stored   = is_array( $stored ) ? $stored : [];

		// 取得 $settings 的 public 屬性，略過不需要搬移的設定
		$properties = array_diff_key( get_object_vars( $settings ), array_flip( self::MIGRATION_EXCLUDED_SETTINGS ) );
		foreach ($properties as $property => $default_value) {
			$original_value      = \get_option($property, $default_value);
			$settings->$property = General::to_same_type($settings->$property, $original_value);
		}

		// 略過的設定維持資料庫原值，沒存過就不寫入
		$values = array_diff_key( $settings->to_array(), array_flip( self::MIGRATION_EXCLUDED_SETTINGS ) );
		$values = array_merge( $values, array_intersect_key( $stored, array_flip( self::MIGRATION_EXCLUDED_SETTINGS ) ) );
		\update_option( Settings::SETTINGS_OPTION_NAME, $values );

		foreach ($properties as $property => $default_value) {
			\delete_option($property);
		}
	}


	/**
	 * 對  {$prefix}_pc_email_records table 新增 identifier 欄位
	 *
	 * @return void
	 */
	private static function extend_email_records_table_identifier_column(): void {
		global $wpdb;

		$table_name = $wpdb->prefix . Plugin::EMAIL_RECORDS_TABLE_NAME;
		try {
			// 檢查表格是否存在
			if (!$wpdb->get_var($wpdb->prepare('SHOW TABLES LIKE %s', $table_name))) {
				Plugin::logger(
					sprintf(
						/* translators: %s: 資料表名稱 */
						__( 'Table %s does not exist, cannot add identifier column', 'power-course' ),
						$table_name
					),
					'critical'
				);
				return;
			}

			// 檢查 identifier 欄位是否已存在
			$column_exists = $wpdb->get_var(
				$wpdb->prepare(
					"SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
				WHERE TABLE_SCHEMA = %s
				AND TABLE_NAME = %s
				AND COLUMN_NAME = 'identifier'",
					DB_NAME,
					$table_name
				)
			);

			if ($column_exists > 0) {
				// identifier 欄位已存在於表格 table 中，跳過新增
				return;
			}

			// 新增欄位 - 表格名稱已經過驗證，使用反引號包圍確保安全
			// 這是相容性更新，表格名稱來自常數，已經過驗證
			$result = $wpdb->query("ALTER TABLE `{$table_name}` ADD COLUMN `identifier` varchar(255) DEFAULT NULL"); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared

			if ($result === false) {
				Plugin::logger(
					__( 'Failed to add identifier column', 'power-course' ),
					'critical',
					[
						'table_name' => $table_name,
						'error'      => $wpdb->last_error,
						'last_query' => $wpdb->last_query,
					]
				);
				return;
			}

			Plugin::logger(
				sprintf(
					/* translators: %s: 資料表名稱 */
					__( 'Identifier column added to table %s successfully', 'power-course' ),
					$table_name
				),
				'info',
				[ 'table_name' => $table_name ]
			);
		} catch (\Throwable $th) {
			Plugin::logger(
				__( 'Exception occurred while adding identifier column', 'power-course' ),
				'critical',
				[
					'table_name' => $table_name,
					'error'      => $th->getMessage(),
				]
			);
		}
	}
}
