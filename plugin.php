<?php

/**
 * Plugin Name:       Power Course | WordPress 最好用的課程外掛
 * Plugin URI:        https://github.com/zenbuapps/wp-power-course
 * Description:       WordPress 最好用的課程外掛
 * Version:           1.8.26
 * Requires at least: 5.7
 * Requires PHP:      8.0
 * Author:            J7
 * Author URI:        https://github.com/j7-dev
 * License:           GPL v2 or later
 * License URI:       https://www.gnu.org/licenses/gpl-2.0.html
 * Text Domain:       power-course
 * Domain Path:       /languages
 * Tags: LMS, online course, online learning, e-learning, e-learning platform
 */

declare(strict_types=1);

namespace J7\PowerCourse;

if (!defined('ABSPATH')) {
	exit; // Exit if accessed directly
}

if (!\class_exists('J7\PowerCourse\Plugin')) {
	$autoload = __DIR__ . '/vendor/autoload.php';
	if (! \is_readable($autoload)) {
		// 缺 vendor/ 通常代表裝到的是 GitHub 原始碼 zipball 而不是 release 打包的 zip，
		// 外掛無法載入，但不能無聲失敗：在後台顯示通知，讓站長知道要重新安裝 release 版本
		\add_action(
			'admin_notices',
			static function (): void {
				if (! \current_user_can('activate_plugins')) {
					return;
				}
				// 外掛沒有載入，翻譯檔也不會被載入，這裡自行載入 languages/
				\load_plugin_textdomain('power-course', false, \dirname(\plugin_basename(__FILE__)) . '/languages');
				\printf(
					'<div class="notice notice-error"><p><strong>%1$s</strong></p><p>%2$s</p><p><a href="%3$s" target="_blank" rel="noopener noreferrer">%4$s</a></p></div>',
					\esc_html__('Power Course cannot be loaded: vendor/autoload.php is missing.', 'power-course'),
					\esc_html__('This usually means the plugin was replaced by the GitHub source code archive instead of the release package. Please download power-course.zip from the latest GitHub release and reinstall it via Plugins > Add New > Upload Plugin (replace current version).', 'power-course'),
					\esc_url('https://github.com/zenbuapps/wp-power-course/releases/latest'),
					\esc_html__('Download the release package', 'power-course')
				);
			}
		);
		return;
	}
	require_once $autoload;

	/**
	 * Class Plugin
	 */
	final class Plugin
	{




		/** @var bool  */
		public static $is_local = false;

		use \J7\WpUtils\Traits\PluginTrait;
		use \J7\WpUtils\Traits\SingletonTrait;

		const COURSE_TABLE_NAME                 = 'pc_avl_coursemeta';
		const CHAPTER_TABLE_NAME                = 'pc_avl_chaptermeta';
		const EMAIL_RECORDS_TABLE_NAME          = 'pc_email_records';
		const STUDENT_LOGS_TABLE_NAME           = 'pc_student_logs';
		const CHAPTER_PROGRESS_TABLE_NAME       = 'pc_chapter_progress';
		const USER_ACCESS_PASS_TABLE_NAME       = 'pc_user_access_pass';
		const ASSIGNMENT_SUBMISSIONS_TABLE_NAME = 'pc_assignment_submissions';
		const ASSIGNMENT_ATTACHMENTS_TABLE_NAME = 'pc_assignment_attachments';
		const ASSIGNMENT_MESSAGES_TABLE_NAME    = 'pc_assignment_messages';

		/**
		 * Constructor
		 */
		public function __construct()
		{
			self::$is_local            = \wp_get_environment_type() === 'local';
			self::$template_page_names = ['course-product', 'classroom', 'my-account', 'my-passes', '404'];

			$this->required_plugins = [
				[
					'name'     => 'WooCommerce',
					'slug'     => 'woocommerce',
					'required' => true,
					'version'  => '7.6.0',
				],
				[
					'name'     => 'Powerhouse',
					'slug'     => 'powerhouse',
					'source'   => 'https://github.com/zenbuapps/wp-powerhouse/releases/latest/download/powerhouse.zip',
					'version'  => '3.3.41',
					'required' => true,
				],
			];

			$this->init(
				[
					'app_name'    => 'Power Course',
					'github_repo' => 'https://github.com/zenbuapps/wp-power-course',
					'callback'    => [Bootstrap::class, 'instance'],
					'capability'  => 'manage_woocommerce',
				]
			);
		}

		/**
		 * Activate
		 * 啟用時創建 avl_coursemeta table 與 MCP 相關資料表
		 *
		 * @return void
		 * @throws \Exception Exception.
		 */
		public function activate(): void
		{
			require_once __DIR__ . '/inc/classes/AbstractTable.php';
			AbstractTable::create_course_table();
			AbstractTable::create_chapter_table();
			AbstractTable::create_email_records_table();
			AbstractTable::create_student_logs_table();
			AbstractTable::create_chapter_progress_table();
			AbstractTable::create_user_access_pass_table();
			AbstractTable::create_assignment_submissions_table();
			AbstractTable::create_assignment_attachments_table();
			AbstractTable::create_assignment_messages_table();

			// 建立 MCP 資料表（wp_pc_mcp_tokens, wp_pc_mcp_activity）
			Api\Mcp\Migration::install();

			self::set_default_product_meta();
		}

		/**
		 * 設定預設的產品 meta
		 * 將所有產品 _is_course 初始值設為 no
		 *
		 * @return void
		 */
		private static function set_default_product_meta(): void
		{
			$post_ids = \get_posts(
				[
					'post_type'   => 'product',
					'numberposts' => -1,
					'fields'      => 'ids',
				]
			);
			foreach ($post_ids as $post_id) {
				$is_course = \get_post_meta($post_id, '_is_course', true);
				if (!$is_course) {
					\update_post_meta($post_id, '_is_course', 'no');
				}
			}
		}


		/**
		 * 記錄日誌
		 *
		 * @param string               $message 訊息
		 * @param string               $level 日誌等級
		 * @param array<string, mixed> $context 上下文
		 * @param int                  $trace_limit 堆疊限制
		 * @return void
		 */
		public static function logger(string $message, string $level = 'debug', array $context = [], int $trace_limit = 0): void
		{
			\J7\WpUtils\Classes\WC::logger($message, $level, $context, 'power-course', $trace_limit);
		}
	}

	// text domain 由 wp-plugin-trait >= 0.2.20 的 PluginTrait::load_textdomain() 自動載入，無需手動呼叫
	Plugin::instance();
}
