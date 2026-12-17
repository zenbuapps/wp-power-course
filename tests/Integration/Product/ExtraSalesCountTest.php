<?php
/**
 * 額外銷量（extra_sales_count）整合測試（Issue #269）
 *
 * 需求（老大裁決）：
 * - 每個銷售方案 / 商品各自有 extra_sales_count，預設 0
 * - 方案卡、單堂課卡（「OO 位學員已購買」）與課程頁「已售出」都顯示 真實銷量 + extra，共用同一個數字
 * - 後台編輯畫面可填；報表與暢銷排行繼續用真實銷量（total_sales 不被改動）
 * - 既有站升級顯示不變（沒有 meta 時 = 真實銷量）
 *
 * @group product
 * @group extra-sales-count
 */

declare( strict_types=1 );

namespace Tests\Integration\Product;

use Tests\Integration\TestCase;
use J7\PowerCourse\Plugin;
use J7\PowerCourse\BundleProduct\Helper;
use J7\PowerCourse\Utils\SalesCount;

/**
 * Class ExtraSalesCountTest
 */
class ExtraSalesCountTest extends TestCase {

	/**
	 * 初始化依賴
	 */
	protected function configure_dependencies(): void {
		// 無需額外依賴
	}

	/**
	 * 每個測試以管理員身分執行（REST 端點需要 manage_woocommerce）
	 */
	public function set_up(): void {
		parent::set_up();
		$admin_id = $this->factory()->user->create( [ 'role' => 'administrator' ] );
		\wp_set_current_user( $admin_id );
	}

	/**
	 * 建立課程並設定真實銷量與 meta
	 *
	 * @param int                  $total_sales 真實銷量
	 * @param array<string, mixed> $meta        其他 meta
	 * @return \WC_Product
	 */
	private function make_course( int $total_sales, array $meta = [] ): \WC_Product {
		$course_id = $this->create_course( [ 'post_title' => '額外銷量測試課程' ] );
		\update_post_meta( $course_id, 'total_sales', $total_sales );
		foreach ( $meta as $key => $value ) {
			\update_post_meta( $course_id, $key, $value );
		}
		\clean_post_cache( $course_id );
		$product = \wc_get_product( $course_id );
		$this->assertInstanceOf( \WC_Product::class, $product );
		return $product;
	}

	/**
	 * 建立歸屬於課程的銷售方案
	 *
	 * @param int                  $course_id   課程 id
	 * @param int                  $total_sales 真實銷量
	 * @param array<string, mixed> $meta        其他 meta
	 * @return \WC_Product
	 */
	private function make_bundle( int $course_id, int $total_sales, array $meta = [] ): \WC_Product {
		$bundle_id = $this->factory()->post->create(
			[
				'post_title'  => '額外銷量測試方案',
				'post_status' => 'publish',
				'post_type'   => 'product',
			]
		);
		\wp_set_object_terms( $bundle_id, 'simple', 'product_type' );
		\update_post_meta( $bundle_id, 'bundle_type', 'single_course' );
		\update_post_meta( $bundle_id, Helper::LINK_COURSE_IDS_META_KEY, (string) $course_id );
		\update_post_meta( $bundle_id, '_price', '399' );
		\update_post_meta( $bundle_id, '_regular_price', '399' );
		\update_post_meta( $bundle_id, 'total_sales', $total_sales );
		foreach ( $meta as $key => $value ) {
			\update_post_meta( $bundle_id, $key, $value );
		}
		\clean_post_cache( $bundle_id );
		$product = \wc_get_product( $bundle_id );
		$this->assertInstanceOf( \WC_Product::class, $product );
		return $product;
	}

	/**
	 * 渲染模板並回傳輸出
	 *
	 * @param string      $name    模板名稱
	 * @param \WC_Product $product 商品
	 * @return string
	 */
	private function render( string $name, \WC_Product $product ): string {
		return (string) Plugin::load_template( $name, [ 'product' => $product ], false );
	}

	/**
	 * 取出模板輸出中的數字
	 *
	 * @param string $html 輸出
	 * @return int[]
	 */
	private function numbers_in( string $html ): array {
		\preg_match_all( '/\d+/', \wp_strip_all_tags( $html ), $m );
		return \array_map( 'intval', $m[0] );
	}

	/**
	 * 既有站升級：沒有 extra_sales_count meta 時，顯示 = 真實銷量
	 *
	 * @test
	 * @group happy
	 */
	public function test_no_meta_keeps_real_sales(): void {
		$product = $this->make_course( 7 );

		$this->assertSame( 0, SalesCount::get_extra( $product ) );
		$this->assertSame( 7, SalesCount::get_display_total( $product ) );
	}

	/**
	 * 顯示 = 真實銷量 + extra，且真實 total_sales 不被改動（報表 / 暢銷排行用）
	 *
	 * @test
	 * @group happy
	 */
	public function test_display_total_adds_extra_without_touching_real_sales(): void {
		$product = $this->make_course( 3, [ SalesCount::EXTRA_META_KEY => '5' ] );

		$this->assertSame( 8, SalesCount::get_display_total( $product ) );
		$this->assertSame( 3, (int) $product->get_total_sales() );
		$this->assertSame( '3', (string) \get_post_meta( $product->get_id(), 'total_sales', true ) );
	}

	/**
	 * 異常 meta（負數、文字、陣列）一律視為 0
	 *
	 * @test
	 * @group edge
	 * @dataProvider invalid_meta_provider
	 *
	 * @param mixed $raw 異常值
	 */
	public function test_invalid_meta_is_treated_as_zero( mixed $raw ): void {
		$product = $this->make_course( 4, [ SalesCount::EXTRA_META_KEY => $raw ] );

		$this->assertSame( 0, SalesCount::get_extra( $product ) );
		$this->assertSame( 4, SalesCount::get_display_total( $product ) );
	}

	/**
	 * @return array<string, array{0: mixed}>
	 */
	public static function invalid_meta_provider(): array {
		return [
			'負數'   => [ '-10' ],
			'文字'   => [ 'abc' ],
			'空字串' => [ '' ],
			'陣列'   => [ [ 1, 2 ] ],
		];
	}

	/**
	 * sanitize_meta：有帶才正規化成非負整數字串；沒帶不新增 key（部分更新不覆寫）
	 *
	 * @test
	 * @group edge
	 */
	public function test_sanitize_meta(): void {
		$this->assertSame( [ 'extra_sales_count' => '7' ], SalesCount::sanitize_meta( [ 'extra_sales_count' => 7 ] ) );
		$this->assertSame( [ 'extra_sales_count' => '12' ], SalesCount::sanitize_meta( [ 'extra_sales_count' => '12' ] ) );
		$this->assertSame( [ 'extra_sales_count' => '0' ], SalesCount::sanitize_meta( [ 'extra_sales_count' => '-3' ] ) );
		$this->assertSame( [ 'extra_sales_count' => '0' ], SalesCount::sanitize_meta( [ 'extra_sales_count' => 'abc' ] ) );
		$this->assertSame( [ 'extra_sales_count' => '0' ], SalesCount::sanitize_meta( [ 'extra_sales_count' => [ 'x' ] ] ) );
		$this->assertSame( [ 'name' => 'x' ], SalesCount::sanitize_meta( [ 'name' => 'x' ] ) );
	}

	/**
	 * 課程頁「已售出」顯示 真實 + extra
	 *
	 * @test
	 * @group happy
	 */
	public function test_total_sales_template_shows_display_total(): void {
		$product = $this->make_course(
			3,
			[
				'show_total_sales'         => 'yes',
				SalesCount::EXTRA_META_KEY => '20',
			]
		);

		$this->assertSame( [ 23 ], $this->numbers_in( $this->render( 'stock/total_sales', $product ) ) );
	}

	/**
	 * 單堂課卡「OO 位學員已購買」與課程頁「已售出」顯示同一個數字
	 *
	 * @test
	 * @group happy
	 */
	public function test_single_course_card_and_course_page_share_same_number(): void {
		$product = $this->make_course(
			2,
			[
				'show_total_sales'         => 'yes',
				'show_customer_amount'     => 'yes',
				SalesCount::EXTRA_META_KEY => '10',
			]
		);

		$sold     = $this->numbers_in( $this->render( 'stock/total_sales', $product ) );
		$customer = $this->numbers_in( $this->render( 'customer_amount', $product ) );

		$this->assertSame( [ 12 ], $sold );
		$this->assertSame( $sold, $customer );
	}

	/**
	 * 真實銷量為 0、extra > 0 時，「OO 位學員已購買」依顯示數字出現
	 *
	 * @test
	 * @group edge
	 */
	public function test_customer_amount_shows_when_only_extra(): void {
		$product = $this->make_course(
			0,
			[
				'show_customer_amount'     => 'yes',
				SalesCount::EXTRA_META_KEY => '4',
			]
		);

		$this->assertSame( [ 4 ], $this->numbers_in( $this->render( 'customer_amount', $product ) ) );
	}

	/**
	 * 既有站：真實銷量 0 且沒有 extra 時，「OO 位學員已購買」維持隱藏
	 *
	 * @test
	 * @group edge
	 */
	public function test_customer_amount_hidden_when_zero(): void {
		$product = $this->make_course( 0, [ 'show_customer_amount' => 'yes' ] );

		$this->assertSame( '', \trim( $this->render( 'customer_amount', $product ) ) );
	}

	/**
	 * 方案卡用方案自己的 extra，不吃課程的 extra
	 *
	 * @test
	 * @group happy
	 */
	public function test_bundle_card_uses_its_own_extra(): void {
		$course = $this->make_course(
			1,
			[
				'show_customer_amount'     => 'yes',
				SalesCount::EXTRA_META_KEY => '100',
			]
		);
		$bundle = $this->make_bundle( $course->get_id(), 6, [ SalesCount::EXTRA_META_KEY => '9' ] );

		$this->assertSame( [ 15 ], $this->numbers_in( $this->render( 'customer_amount', $bundle ) ) );
	}

	/**
	 * 後台儲存課程：REST 正規化並回傳 extra_sales_count；不影響真實 total_sales
	 *
	 * @test
	 * @group happy
	 */
	public function test_course_rest_save_and_read(): void {
		$product = $this->make_course( 3 );
		$id      = $product->get_id();

		$request = new \WP_REST_Request( 'POST', "/power-course/courses/{$id}" );
		$request->set_body_params( [ SalesCount::EXTRA_META_KEY => '-8' ] );
		$response = \rest_do_request( $request );
		$this->assertSame( 200, $response->get_status(), (string) \wp_json_encode( $response->get_data() ) );
		$this->assertSame( '0', (string) \get_post_meta( $id, SalesCount::EXTRA_META_KEY, true ) );

		$request = new \WP_REST_Request( 'POST', "/power-course/courses/{$id}" );
		$request->set_body_params( [ SalesCount::EXTRA_META_KEY => '25' ] );
		$response = \rest_do_request( $request );
		$this->assertSame( 200, $response->get_status() );
		$this->assertSame( '25', (string) \get_post_meta( $id, SalesCount::EXTRA_META_KEY, true ) );
		$this->assertSame( '3', (string) \get_post_meta( $id, 'total_sales', true ) );

		$response = \rest_do_request( new \WP_REST_Request( 'GET', "/power-course/courses/{$id}" ) );
		$data     = $response->get_data();
		$this->assertIsArray( $data );
		$this->assertSame( 25, $data[ SalesCount::EXTRA_META_KEY ] );
	}

	/**
	 * 後台儲存銷售方案：REST 正規化並回傳 extra_sales_count；不影響真實 total_sales
	 *
	 * @test
	 * @group happy
	 */
	public function test_bundle_rest_save_and_read(): void {
		$course = $this->make_course( 0 );
		$bundle = $this->make_bundle( $course->get_id(), 6 );
		$id     = $bundle->get_id();

		$request = new \WP_REST_Request( 'POST', "/power-course/bundle_products/{$id}" );
		// 前端編輯方案一律帶 type（後端 callback 依此決定 product_type）
		$request->set_body_params(
			[
				'type'                     => 'simple',
				SalesCount::EXTRA_META_KEY => '30',
			]
		);
		$response = \rest_do_request( $request );
		$this->assertSame( 200, $response->get_status(), (string) \wp_json_encode( $response->get_data() ) );
		$this->assertSame( '30', (string) \get_post_meta( $id, SalesCount::EXTRA_META_KEY, true ) );
		$this->assertSame( '6', (string) \get_post_meta( $id, 'total_sales', true ) );

		// 後台方案列表（CourseBundles）用的就是這支 GET
		$request = new \WP_REST_Request( 'GET', '/power-course/bundle_products' );
		$request->set_query_params( [ 'include' => [ $id ] ] );
		$response = \rest_do_request( $request );
		$data     = $response->get_data();
		$this->assertIsArray( $data );
		$this->assertCount( 1, $data );
		$this->assertSame( 30, $data[0][ SalesCount::EXTRA_META_KEY ] );
		$this->assertSame( 6, (int) $data[0]['total_sales'] );
	}
}
