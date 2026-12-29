<?php
/**
 * AtHelper label 延後取翻譯的整合測試（Issue #445）
 *
 * @group email
 * @group issue-445
 */

declare( strict_types=1 );

namespace Tests\Integration\Email;

use Tests\Integration\TestCase;
use J7\PowerCourse\PowerEmail\Resources\Email\Trigger\AtHelper;

/**
 * Class AtHelperLazyLabelTest
 * init 之前建立 AtHelper 不能取翻譯，但 label 讀出來的值必須和原本一樣
 */
class AtHelperLazyLabelTest extends TestCase {

	/** @var array<string> 取翻譯的 msgid 紀錄 */
	private array $translated = [];

	/**
	 * 模擬 init 之前的時間點，並記錄 power-course 的翻譯呼叫
	 */
	public function set_up(): void {
		parent::set_up();
		// WP_UnitTestCase 的 tear_down 會還原 $wp_actions
		unset( $GLOBALS['wp_actions']['init'] );
		$this->translated = [];
		\add_filter(
			'gettext_power-course',
			function ( string $translation, string $text ): string {
				$this->translated[] = $text;
				return $translation;
			},
			10,
			2
		);
	}

	/**
	 * 初始化依賴
	 */
	protected function configure_dependencies(): void {
	}

	/**
	 * @test
	 * @group smoke
	 */
	public function test_init之前建立實例不取翻譯_hook與meta_key可用(): void {
		foreach ( AtHelper::$allowed_slugs as $slug ) {
			$helper = new AtHelper( $slug );
			$this->assertSame( $slug, $helper->slug );
			$this->assertSame( "power_email_send_{$slug}", $helper->hook );
			$this->assertSame( "{$slug}_at", $helper->meta_key_at );
			$this->assertSame( "{$slug}_sent_at", $helper->meta_key_sent_at );
		}
		$this->assertSame( [], $this->translated, 'init 之前建立 AtHelper 不應取翻譯' );
	}

	/**
	 * @test
	 * @group happy
	 */
	public function test_init之前建立的實例_讀label得到與原本相同的譯文(): void {
		$helper = new AtHelper( AtHelper::ASSIGNMENT_GRADED );
		$this->assertTrue( isset( $helper->label ) );
		$this->assertFalse( empty( $helper->label ) );
		$this->assertSame( '作業批改時', $helper->label );
		$this->assertSame( '作業批改時', $helper->label );
		$this->assertSame( [ 'When assignment graded' ], $this->translated, 'label 只在第一次讀取時取翻譯' );

		// label 是公開屬性，外部寫入要維持可用
		$other        = new AtHelper( AtHelper::COURSE_GRANTED );
		$other->label = '自訂';
		$this->assertSame( '自訂', $other->label );
	}
}
