<?php
/**
 * 版本更新時的設定搬移整合測試（Issue #510）
 *
 * 每次更新都會執行 Compatibility::compatibility()，並把 0.10.0 以前的獨立選項搬進 power_course_settings。
 * `comment_moderation` 是 1.8.17 才新增的設定，沒有舊選項要搬，且和 WordPress 核心選項同名，
 * 搬移時必須完全略過，否則會清掉站長在「設定 → 討論」的設定。
 *
 * @group settings
 * @group compatibility
 */

declare( strict_types=1 );

namespace Tests\Integration\Compatibility;

use J7\PowerCourse\Compatibility\Compatibility;
use J7\PowerCourse\Plugin;
use J7\PowerCourse\Resources\Settings\Model\Settings;
use Tests\Integration\TestCase;

/**
 * Class MigrationSettingsTest
 */
class MigrationSettingsTest extends TestCase {

	const VERSION_OPTION = 'pc_compatibility_action_scheduled';

	/** 初始化依賴 */
	protected function configure_dependencies(): void {
		// 直接使用 Compatibility 與 Settings Model
	}

	/** 每個測試前清掉設定與單例（資料庫變更由 WP_UnitTestCase 的交易還原） */
	public function set_up(): void {
		parent::set_up();
		\delete_option( Settings::SETTINGS_OPTION_NAME );
		\delete_option( 'comment_moderation' );
		$this->reset_settings_instance();
	}

	/** 每個測試後清掉單例 */
	public function tear_down(): void {
		parent::tear_down();
		$this->reset_settings_instance();
	}

	/**
	 * WordPress 設定（1 / 0 / 不存在）× Power Course 設定（yes / no / 沒存過）
	 *
	 * @return array<string, array{string|null, string|null}>
	 */
	public function provide_moderation_settings(): array {
		$cases = [];
		foreach ( [ '1', '0', null ] as $core ) {
			foreach ( [ 'yes', 'no', null ] as $plugin ) {
				$cases[ sprintf( 'WordPress=%s／Power Course=%s', $core ?? '不存在', $plugin ?? '沒存過' ) ] = [ $core, $plugin ];
			}
		}
		return $cases;
	}

	/**
	 * @test
	 * @dataProvider provide_moderation_settings
	 * @param string|null $core   WordPress 的 comment_moderation，null 代表不存在
	 * @param string|null $plugin Power Course 的 comment_moderation，null 代表沒存過
	 */
	public function test_連續更新兩次_兩邊的留言審核設定都不變( ?string $core, ?string $plugin ): void {
		if ( null !== $core ) {
			\update_option( 'comment_moderation', $core );
		}
		$stored = [ 'pc_watermark_qty' => 3 ];
		if ( null !== $plugin ) {
			$stored['comment_moderation'] = $plugin;
		}
		\update_option( Settings::SETTINGS_OPTION_NAME, $stored );

		foreach ( [ '第一次', '第二次' ] as $round ) {
			$this->run_update();

			$this->assertSame( $core ?? '不存在', \get_option( 'comment_moderation', '不存在' ), "{$round}更新後 WordPress 設定被改動" );

			$settings = (array) \get_option( Settings::SETTINGS_OPTION_NAME );
			$this->assertSame( $plugin ?? '沒存過', $settings['comment_moderation'] ?? '沒存過', "{$round}更新後 Power Course 設定被改動" );
			$this->assertSame( $plugin ?? 'yes', Settings::instance()->comment_moderation, "{$round}更新後實際生效的設定不對" );
			$this->assertSame( 3, $settings['pc_watermark_qty'], "{$round}更新後其他設定被改動" );
		}
	}

	/** @test */
	public function test_全新安裝_沒有任何設定時不會寫入留言審核設定(): void {
		\update_option( 'comment_moderation', '1' );

		$this->run_update();

		$this->assertSame( '1', \get_option( 'comment_moderation' ) );
		$this->assertArrayNotHasKey( 'comment_moderation', (array) \get_option( Settings::SETTINGS_OPTION_NAME ) );
	}

	/** @test */
	public function test_舊站的獨立選項照常搬移並刪除(): void {
		$legacy = [
			'course_permalink_structure'    => 'my-courses',
			'hide_myaccount_courses'        => 'yes',
			'fix_video_and_tabs_mobile'     => 'yes',
			'pc_header_offset'              => '80',
			'hide_courses_in_main_query'    => 'yes',
			'hide_courses_in_search_result' => 'yes',
			'pc_watermark_qty'              => '5',
			'pc_watermark_color'            => 'rgba(1, 2, 3, 0.4)',
			'pc_watermark_interval'         => '20',
			'pc_watermark_text'             => '舊浮水印',
			'pc_pdf_watermark_qty'          => '6',
			'pc_pdf_watermark_color'        => 'rgba(4, 5, 6, 0.7)',
			'pc_pdf_watermark_text'         => '舊 PDF 浮水印',
		];
		foreach ( $legacy as $key => $value ) {
			\update_option( $key, $value );
		}
		\update_option( 'comment_moderation', '1' );

		$this->run_update();

		$settings = (array) \get_option( Settings::SETTINGS_OPTION_NAME );
		foreach ( $legacy as $key => $value ) {
			$expected = in_array( $key, [ 'pc_watermark_qty', 'pc_watermark_interval', 'pc_pdf_watermark_qty' ], true ) ? (int) $value : $value;
			$this->assertSame( $expected, $settings[ $key ], "{$key} 沒有搬進 power_course_settings" );
			$this->assertFalse( \get_option( $key ), "{$key} 舊選項沒有刪除" );
		}
		$this->assertSame( '1', \get_option( 'comment_moderation' ) );
	}

	/** @test */
	public function test_更新不會改動站長現在的其他設定(): void {
		$current = [
			'course_access_trigger'            => 'processing',
			'course_permalink_structure'       => 'lessons',
			'auto_grant_courses'               => [
				[
					'course_id'   => 123,
					'limit_type'  => 'fixed',
					'limit_value' => 30,
					'limit_unit'  => 'day',
				],
			],
			'hide_myaccount_courses'           => 'yes',
			'hide_myaccount_access_passes'     => 'yes',
			'access_pass_expiring_days'        => 14,
			'comment_moderation'               => 'no',
			'fix_video_and_tabs_mobile'        => 'yes',
			'fix_video_and_tabs_mobile_target' => 'tabs_only',
			'enroll_button_text'               => '我要上課',
			'pc_header_offset'                 => '64',
			'hide_courses_in_main_query'       => 'yes',
			'hide_courses_in_search_result'    => 'yes',
			'pc_watermark_qty'                 => 4,
			'pc_watermark_color'               => 'rgba(9, 9, 9, 0.9)',
			'pc_watermark_interval'            => 33,
			'pc_watermark_text'                => '自訂',
			'pc_pdf_watermark_qty'             => 7,
			'pc_pdf_watermark_color'           => 'rgba(8, 8, 8, 0.8)',
			'pc_pdf_watermark_text'            => '自訂 PDF',
		];
		$this->assertSameSets( array_keys( get_object_vars( new Settings() ) ), array_keys( $current ), '新增設定時請一併補上，並確認鍵名沒有和其他選項同名' );
		\update_option( Settings::SETTINGS_OPTION_NAME, $current );

		$this->run_update();
		$this->run_update();

		$this->assertEquals( $current, \get_option( Settings::SETTINGS_OPTION_NAME ) );
	}

	/** 模擬一次版本更新：建構子先刪掉版本紀錄，再由排程執行相容程序 */
	private function run_update(): void {
		\delete_option( self::VERSION_OPTION );
		$this->reset_settings_instance();
		// BundleProduct::get_all_bundle_products() 既有的提示，和設定搬移無關
		$this->setExpectedIncorrectUsage( 'wpdb::prepare' );
		Compatibility::compatibility();
		$this->reset_settings_instance();
		$this->assertSame( Plugin::$version, \get_option( self::VERSION_OPTION ) );
	}

	/** 清掉 Settings 單例，讓下一次重新讀取資料庫 */
	private function reset_settings_instance(): void {
		$property = new \ReflectionProperty( Settings::class, 'dto_instance' );
		$property->setAccessible( true );
		$property->setValue( null, null );
	}
}
