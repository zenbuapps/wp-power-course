<?php
/**
 * 沒設定過自訂評分的課程，銷售頁隱藏評分（Issue #452）
 *
 * @group course
 * @group issue-452
 */

declare( strict_types=1 );

namespace Tests\Integration\Course;

use Tests\Integration\TestCase;
use J7\PowerCourse\Plugin;
use J7\PowerCourse\Api\Course as CourseApi;

/**
 * Class CustomRatingUnsetTest
 */
class CustomRatingUnsetTest extends TestCase {

	/**
	 * 初始化依賴
	 */
	protected function configure_dependencies(): void {
		// 無需額外依賴
	}

	/**
	 * 建立課程
	 *
	 * @param string|null $rating      custom_rating 的 meta 值，null 代表不建立 meta
	 * @param string      $show_review 是否開啟「顯示課程評分星等」
	 */
	private function make_course( ?string $rating, string $show_review = 'yes' ): \WC_Product {
		$course_id = $this->create_course();
		\update_post_meta( $course_id, 'show_review', $show_review );
		\update_post_meta( $course_id, 'extra_review_count', '7' );
		if ( null !== $rating ) {
			\update_post_meta( $course_id, 'custom_rating', $rating );
		}
		return $this->reload( $course_id );
	}

	/**
	 * 清掉快取後重新讀取課程
	 *
	 * @param int $course_id 課程 ID
	 */
	private function reload( int $course_id ): \WC_Product {
		\clean_post_cache( $course_id );
		$product = \wc_get_product( $course_id );
		$this->assertInstanceOf( \WC_Product::class, $product );
		return $product;
	}

	/**
	 * 渲染銷售頁頁首
	 *
	 * @param \WC_Product $product 課程
	 */
	private function render_header( \WC_Product $product ): string {
		$GLOBALS['course'] = $product;
		return (string) Plugin::load_template( 'course-product/header', [ 'product' => $product ], false );
	}

	/**
	 * 透過課程編輯 API 存檔
	 *
	 * @param int                   $course_id 課程 ID
	 * @param array<string, string> $body      表單欄位
	 */
	private function save( int $course_id, array $body ): void {
		\wp_set_current_user( $this->factory()->user->create( [ 'role' => 'administrator' ] ) );
		$request = new \WP_REST_Request( 'POST', "/power-course/courses/{$course_id}" );
		$request->set_url_params( [ 'id' => (string) $course_id ] );
		$request->set_body_params( $body );
		$response = CourseApi::instance()->post_courses_with_id_callback( $request );
		$this->assertInstanceOf( \WP_REST_Response::class, $response );
	}

	/**
	 * @test
	 * @group happy
	 * Rule: 沒設定過評分時，評分區塊（星星、分數、評論數）完全不輸出，API 回 null
	 * @dataProvider provide_unset
	 *
	 * @param string|null $rating meta 值
	 */
	public function test_沒設定過評分時不輸出評分( ?string $rating ): void {
		$product = $this->make_course( $rating );

		$html = $this->render_header( $product );
		$this->assertStringNotContainsString( 'pc-rating', $html );
		$this->assertStringNotContainsString( '(7)', $html );
		// 與「開關關閉」的輸出一致，代表沒有留下空白列（忽略模板縮排）
		$product->update_meta_data( 'show_review', 'no' );
		$product->save_meta_data();
		$this->assertSame(
			preg_replace( '/\s+/', '', $this->render_header( $product ) ),
			preg_replace( '/\s+/', '', $html )
		);

		$record = CourseApi::instance()->format_course_records( $product );
		$this->assertArrayHasKey( 'custom_rating', $record );
		$this->assertNull( $record['custom_rating'] );
	}

	/**
	 * @return array<string, array{0: string|null}>
	 */
	public function provide_unset(): array {
		return [
			'meta 不存在' => [ null ],
			'空字串'     => [ '' ],
		];
	}

	/**
	 * @test
	 * @group happy
	 * Rule: 存過評分（含 0 分）時照常顯示，API 回傳存的分數
	 * @dataProvider provide_set
	 *
	 * @param string $rating       meta 值
	 * @param float  $expected     分數
	 * @param int    $checked      被選中的星星數
	 */
	public function test_存過評分時照常顯示( string $rating, float $expected, int $checked ): void {
		$product = $this->make_course( $rating );

		$html = $this->render_header( $product );
		$this->assertStringContainsString( "<span class=\"text-xl font-bold\">{$expected}</span>", $html );
		$this->assertStringContainsString( '<span>(7)</span>', $html );
		$this->assertSame( 10, preg_match_all( '/<input type="radio"/', $html ) );
		$this->assertSame( $checked, substr_count( $html, 'checked="checked"' ) );
		$this->assertSame( 0.0 === $expected ? 10 : 0, substr_count( $html, 'style="opacity:.2"' ) );

		$this->assertSame( $expected, CourseApi::instance()->format_course_records( $product )['custom_rating'] );
	}

	/**
	 * @return array<string, array{0: string, 1: float, 2: int}>
	 */
	public function provide_set(): array {
		return [
			'0 分'   => [ '0', 0.0, 0 ],
			'2.5 分' => [ '2.5', 2.5, 1 ],
			'5 分'   => [ '5', 5.0, 1 ],
		];
	}

	/**
	 * @test
	 * @group edge
	 * Rule: 開關關閉時，不論有沒有存過評分都不顯示
	 * @dataProvider provide_switch_off
	 *
	 * @param string|null $rating meta 值
	 */
	public function test_開關關閉時不輸出評分( ?string $rating ): void {
		$html = $this->render_header( $this->make_course( $rating, 'no' ) );
		$this->assertStringNotContainsString( 'pc-rating', $html );
	}

	/**
	 * @return array<string, array{0: string|null}>
	 */
	public function provide_switch_off(): array {
		return [
			'沒設定'   => [ null ],
			'0 分'   => [ '0' ],
			'2.5 分' => [ '2.5' ],
		];
	}

	/**
	 * @test
	 * @group happy
	 * Rule: 沒送評分的存檔不會寫入評分；主動設定（含 0 分）後才顯示
	 */
	public function test_存檔流程(): void {
		$course_id = $this->make_course( null )->get_id();

		$this->save( $course_id, [ 'name' => '改名', 'show_review' => 'yes', 'extra_review_count' => '7' ] );
		$this->assertSame( '改名', $this->reload( $course_id )->get_name(), '存檔必須確實寫到這門課' );
		$this->assertFalse( \metadata_exists( 'post', $course_id, 'custom_rating' ) );
		$this->assertStringNotContainsString( 'pc-rating', $this->render_header( $this->reload( $course_id ) ) );

		$this->save( $course_id, [ 'custom_rating' => '4.5' ] );
		$this->assertStringContainsString( '>4.5</span>', $this->render_header( $this->reload( $course_id ) ) );

		$this->save( $course_id, [ 'custom_rating' => '0' ] );
		$this->assertTrue( \metadata_exists( 'post', $course_id, 'custom_rating' ) );
		$this->assertStringContainsString( '<span class="text-xl font-bold">0</span>', $this->render_header( $this->reload( $course_id ) ) );
	}
}
