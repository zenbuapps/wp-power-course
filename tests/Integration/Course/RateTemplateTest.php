<?php
/**
 * 星等模板（components/rate）整合測試（Issue #452）
 *
 * @group course
 * @group issue-452
 */

declare( strict_types=1 );

namespace Tests\Integration\Course;

use Tests\Integration\TestCase;
use J7\PowerCourse\Plugin;

/**
 * Class RateTemplateTest
 */
class RateTemplateTest extends TestCase {

	/**
	 * 初始化依賴
	 */
	protected function configure_dependencies(): void {
		// 無需額外依賴，直接渲染模板
	}

	/**
	 * 渲染星等模板，回傳所有星星的 <input>
	 *
	 * @param array<string, mixed> $args 模板參數
	 * @return array<int, string>
	 */
	private function render_stars( array $args ): array {
		$html = (string) Plugin::load_template( 'rate', $args, false );
		preg_match_all( '/<input[^>]*>/', $html, $matches );
		return $matches[0];
	}

	/**
	 * @test
	 * @group happy
	 * Rule: 四捨五入後不到半顆星時，沒有任何一顆是實心
	 * @dataProvider provide_empty_values
	 *
	 * @param float $value 分數
	 * @param bool  $half  是否允許半星
	 */
	public function test_沒有星等時全部是空星( float $value, bool $half ): void {
		$stars = $this->render_stars(
			[
				'value' => $value,
				'half'  => $half,
			]
		);

		$this->assertCount( $half ? 10 : 5, $stars );
		foreach ( $stars as $star ) {
			$this->assertStringContainsString( 'style="opacity:.2"', $star );
			$this->assertStringContainsString( 'disabled', $star );
			$this->assertStringNotContainsString( 'checked', $star );
		}
	}

	/**
	 * @return array<string, array{0: float, 1: bool}>
	 */
	public function provide_empty_values(): array {
		return [
			'0 分，半星' => [ 0.0, true ],
			'0 分，整星' => [ 0.0, false ],
			'0.1 分'    => [ 0.1, true ],
		];
	}

	/**
	 * @test
	 * @group happy
	 * Rule: 有星等時輸出與修改前相同，只有對應的那一顆被選中
	 * @dataProvider provide_filled_values
	 *
	 * @param float  $value   分數
	 * @param string $checked 被選中的 input value
	 */
	public function test_有星等時選中對應的星星( float $value, string $checked ): void {
		$stars         = $this->render_stars( [ 'value' => $value ] );
		$checked_stars = array_values( array_filter( $stars, static fn( string $star ): bool => str_contains( $star, 'checked="checked"' ) ) );

		$this->assertCount( 1, $checked_stars );
		$this->assertStringContainsString( "value=\"{$checked}\"", $checked_stars[0] );
		$this->assertStringNotContainsString( 'opacity', implode( '', $stars ) );
	}

	/**
	 * @return array<string, array{0: float, 1: string}>
	 */
	public function provide_filled_values(): array {
		return [
			'2.5 分' => [ 2.5, '2.5' ],
			'4 分'   => [ 4.0, '4' ],
			'5 分'   => [ 5.0, '5' ],
		];
	}

	/**
	 * @test
	 * @group edge
	 * Rule: 可點選的星星不套固定樣式，否則點選後不會變成實心
	 */
	public function test_可點選的星星不套固定樣式(): void {
		$stars = $this->render_stars(
			[
				'value'    => 0,
				'disabled' => false,
			]
		);

		$this->assertStringNotContainsString( 'opacity', implode( '', $stars ) );
	}
}
