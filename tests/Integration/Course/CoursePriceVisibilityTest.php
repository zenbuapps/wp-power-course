<?php
/**
 * 逐課「前台顯示金額」開關（show_course_price）整合測試（Issue #268）
 *
 * @group course
 * @group issue-268
 */

declare( strict_types=1 );

namespace Tests\Integration\Course;

use Tests\Integration\TestCase;
use J7\PowerCourse\Plugin;
use J7\PowerCourse\Shortcodes\General;
use J7\PowerCourse\Utils\Course as CourseUtils;
use J7\PowerCourse\Utils\Duplicate;

/**
 * Class CoursePriceVisibilityTest
 * 金額一律用不會與 ID / 其他數字撞到的特殊值（7,391 / 6,283），以「整段 HTML 找不到金額」斷言
 */
class CoursePriceVisibilityTest extends TestCase {

	/** @var string 課程價格 */
	private const COURSE_PRICE = '7391';

	/** @var string 方案價格 */
	private const BUNDLE_PRICE = '6283';

	/**
	 * 初始化依賴
	 */
	protected function configure_dependencies(): void {
		// 無需額外依賴，直接渲染模板
	}

	/**
	 * 每個測試後還原全域狀態
	 */
	public function tear_down(): void {
		unset( $GLOBALS['course'], $GLOBALS['post'], $GLOBALS['current_screen'], $_SERVER['HTTP_REFERER'] );
		\WC()->cart?->empty_cart();
		parent::tear_down();
	}

	/**
	 * 建立課程
	 *
	 * @param string|null          $show 開關值；null = 不寫入 meta（既有課程）
	 * @param array<string, mixed> $args 覆蓋課程參數
	 * @return \WC_Product
	 */
	private function make_course( ?string $show, array $args = [] ): \WC_Product {
		$course_id = $this->create_course( \wp_parse_args( $args, [ 'price' => self::COURSE_PRICE ] ) );
		\update_post_meta( $course_id, 'enable_mobile_fixed_cta', 'yes' );
		if ( null !== $show ) {
			\update_post_meta( $course_id, 'show_course_price', $show );
		}
		return $this->reload( $course_id );
	}

	/**
	 * 建立屬於某課程的銷售方案（內含該課程本身）
	 *
	 * @param int $course_id 課程 ID
	 * @return \WC_Product
	 */
	private function make_bundle( int $course_id ): \WC_Product {
		$bundle_id = $this->create_course(
			[
				'post_title' => '測試方案',
				'_is_course' => 'no',
				'price'      => self::BUNDLE_PRICE,
			]
		);
		\update_post_meta( $bundle_id, 'bundle_type', 'bundle' );
		\update_post_meta( $bundle_id, 'link_course_ids', (string) $course_id );
		\add_post_meta( $bundle_id, 'pbp_product_ids', (string) $course_id );
		return $this->reload( $bundle_id );
	}

	/**
	 * 清快取後重新取得商品
	 *
	 * @param int $id 商品 ID
	 * @return \WC_Product
	 */
	private function reload( int $id ): \WC_Product {
		\clean_post_cache( $id );
		$product = \wc_get_product( $id );
		$this->assertInstanceOf( \WC_Product::class, $product );
		return $product;
	}

	/**
	 * 渲染模板
	 *
	 * @param string      $name    模板名稱
	 * @param \WC_Product $product 商品
	 * @return string
	 */
	private function render( string $name, \WC_Product $product ): string {
		$GLOBALS['course'] = $product;
		return (string) Plugin::load_template( $name, [ 'product' => $product ], false );
	}

	/**
	 * 斷言 HTML 內沒有任何金額
	 *
	 * @param string $html HTML
	 * @param string $where 位置描述
	 */
	private function assert_no_amount( string $html, string $where ): void {
		$this->assertNotSame( '', $html, "{$where} 應有輸出" );
		foreach ( [ '7,391', '7391', '6,283', '6283', 'woocommerce-Price-amount' ] as $needle ) {
			$this->assertStringNotContainsString( $needle, $html, "{$where} 不應出現金額 {$needle}" );
		}
	}

	// ========== 既有課程行為不變 ==========

	/**
	 * @test
	 * @group happy
	 * @dataProvider provide_visible_values
	 *
	 * @param string|null $show 開關值
	 */
	public function test_未設定或為yes時各處照常顯示金額( ?string $show ): void {
		$course = $this->make_course( $show );
		$bundle = $this->make_bundle( $course->get_id() );

		foreach ( [ 'card/pricing', 'card/single-product', 'course-product/body' ] as $template ) {
			$html = $this->render( $template, $course );
			$this->assertStringContainsString( '7,391', $html, "{$template} 應顯示金額" );
			$this->assertStringNotContainsString( '--no-price', $html, "{$template} 不應帶隱藏標記" );
		}
		$this->assertStringContainsString( 'pc-course-card__price h-[2.5rem] md:h-8', $this->render( 'card/pricing', $course ) );
		$this->assertStringContainsString( '<div class="mt-8"><div class="pc-price-html">', $this->render( 'card/single-product', $course ), '既有容器結構不變' );

		$bundle_html = $this->render( 'card/bundle-product', $bundle );
		$this->assertStringContainsString( '6,283', $bundle_html );
		$this->assertMatchesRegularExpression( '/<del[^>]*>.*7,391/s', $bundle_html, '方案內課程的原價照常顯示' );
		$this->assertStringContainsString( '7,391', $course->get_price_html() );
	}

	/**
	 * @return array<string, array{string|null}>
	 */
	public function provide_visible_values(): array {
		return [
			'未設定（既有課程）' => [ null ],
			'空字串'             => [ '' ],
			'yes'                => [ 'yes' ],
		];
	}

	// ========== 關閉時不顯示 ==========

	/**
	 * @test
	 * @group happy
	 */
	public function test_關閉時課程列表卡片不輸出金額與容器(): void {
		$html = $this->render( 'card/pricing', $this->make_course( 'no' ) );

		$this->assert_no_amount( $html, '課程列表卡片' );
		$this->assertStringNotContainsString( 'pc-course-card__price', $html, '固定高度的容器必須整個拿掉' );
		$this->assertStringContainsString( 'pc-course-card--no-price', $html );
	}

	/**
	 * @test
	 * @group happy
	 */
	public function test_關閉時銷售頁購買卡只藏金額不影響按鈕(): void {
		$course = $this->make_course( 'no' );
		$html   = $this->render( 'card/single-product', $course );

		$this->assert_no_amount( $html, '單堂購買卡' );
		$this->assertStringNotContainsString( 'pc-price-html', $html );
		$this->assertStringNotContainsString( '<div class="mt-8"></div>', $html, '不得留下空容器' );
		$this->assertStringContainsString( 'pc-product-card--no-price', $html );
		$this->assertStringContainsString( 'add-to-cart=' . $course->get_id(), $html, '報名按鈕必須保留' );
		$this->assertStringContainsString( 'data-product_id="' . $course->get_id() . '"', $html, '加入購物車按鈕必須保留' );
	}

	/**
	 * @test
	 * @group happy
	 */
	public function test_關閉時蓋過手機CTA自己的價格開關(): void {
		$course = $this->make_course( 'no' );
		\update_post_meta( $course->get_id(), 'show_mobile_fixed_cta_price', 'yes' );
		$html = $this->render( 'course-product/body', $this->reload( $course->get_id() ) );

		$this->assert_no_amount( $html, '手機固定 CTA' );
		$this->assertStringContainsString( 'pc-mobile-cta--no-price', $html );
		$this->assertStringContainsString( 'add-to-cart=' . $course->get_id(), $html );
	}

	/**
	 * @test
	 * @group happy
	 */
	public function test_關閉時所屬銷售方案卡片也不標價(): void {
		$course = $this->make_course( 'no' );
		$bundle = $this->make_bundle( $course->get_id() );
		$html   = $this->render( 'card/bundle-product', $bundle );

		$this->assert_no_amount( $html, '銷售方案卡片' );
		$this->assertStringNotContainsString( '<del', $html );
		$this->assertStringContainsString( 'add-to-cart=' . $bundle->get_id(), $html, '方案報名按鈕必須保留' );
	}

	/**
	 * 設定特價（7391 → 4952，自動折數為 67）
	 *
	 * @param int  $id        商品 ID
	 * @param bool $scheduled 是否有特價期限（會顯示倒數）
	 * @param string $sale    特價
	 * @return \WC_Product
	 */
	private function put_on_sale( int $id, bool $scheduled = false, string $sale = '4952' ): \WC_Product {
		\update_post_meta( $id, '_sale_price', $sale );
		\update_post_meta( $id, '_price', $sale );
		if ( $scheduled ) {
			\update_post_meta( $id, '_sale_price_dates_from', time() - 3600 );
			\update_post_meta( $id, '_sale_price_dates_to', time() + DAY_IN_SECONDS );
		}
		return $this->reload( $id );
	}

	/** @var string 折數標籤的樣式 class（只有這個標籤使用） */
	private const DISCOUNT_BADGE = 'bg-red-100 text-red-500';

	/**
	 * @test
	 * @group happy
	 */
	public function test_顯示金額時折數標籤維持原樣(): void {
		foreach ( [ null, 'yes' ] as $show ) {
			$html = $this->render( 'card/single-product', $this->put_on_sale( $this->make_course( $show )->get_id() ) );
			$this->assertStringContainsString( self::DISCOUNT_BADGE, $html );
			$this->assertMatchesRegularExpression( '/font-bold">67 [^<]+<\/span>/', $html );
			$this->assertStringContainsString( '4,952', $html );
		}
	}

	/**
	 * @test
	 * @group happy
	 * @dataProvider provide_sale_prices
	 *
	 * @param string $sale 特價（'0' 時標籤為「免費」）
	 */
	public function test_關閉時自動算出的折數標籤與容器都不輸出( string $sale ): void {
		$course = $this->put_on_sale( $this->make_course( 'no' )->get_id(), false, $sale );
		$html   = $this->render( 'card/single-product', $course );

		$this->assert_no_amount( $html, '特價中的單堂購買卡' );
		$this->assertStringNotContainsString( self::DISCOUNT_BADGE, $html );
		$this->assertSame( '', \trim( $this->render( 'countdown/sales', $course ) ), '沒有倒數時整個容器都不得輸出' );
		$this->assertStringContainsString( 'add-to-cart=' . $course->get_id(), $html );

		// 免費課程卡片共用同一個標籤
		\update_post_meta( $course->get_id(), 'is_free', 'yes' );
		$this->assertStringNotContainsString( self::DISCOUNT_BADGE, $this->render( 'card/single-product', $this->reload( $course->get_id() ) ) );
	}

	/**
	 * @return array<string, array{string}>
	 */
	public function provide_sale_prices(): array {
		return [
			'67 折'  => [ '4952' ],
			'特價 0' => [ '0' ],
		];
	}

	/**
	 * @test
	 * @group edge
	 */
	public function test_關閉時特價倒數仍保留只拿掉折數(): void {
		$course = $this->put_on_sale( $this->make_course( 'no' )->get_id(), true );
		$html   = $this->render( 'countdown/sales', $course );

		$this->assertStringContainsString( \esc_html__( 'Remaining', 'power-course' ), $html );
		$this->assertStringNotContainsString( self::DISCOUNT_BADGE, $html );
	}

	/**
	 * 方案卡片沒有自動折數；bundle_type_label 是店家自填文字，內容寫折數也要保留
	 *
	 * @test
	 * @group edge
	 */
	public function test_關閉時方案沒有自動折數且店家自填標籤保留(): void {
		$course = $this->put_on_sale( $this->make_course( 'no' )->get_id() );
		$bundle = $this->make_bundle( $course->get_id() );
		\update_post_meta( $bundle->get_id(), 'bundle_type_label', '早鳥 8 折' );
		\update_post_meta( $bundle->get_id(), '_sale_price', '4209' );
		\update_post_meta( $bundle->get_id(), '_price', '4209' );
		$html = $this->render( 'card/bundle-product', $this->reload( $bundle->get_id() ) );

		$this->assert_no_amount( $html, '特價中的方案卡片' );
		$this->assertStringNotContainsString( '4,209', $html );
		$this->assertStringNotContainsString( self::DISCOUNT_BADGE, $html );
		$this->assertStringNotContainsString( '67', \wp_strip_all_tags( $html ) );
		$this->assertStringContainsString( '早鳥 8 折', $html );
	}

	/**
	 * 別門課的方案包含「隱藏金額的課程」時，方案價照常顯示，只藏那門課的原價
	 *
	 * @test
	 * @group edge
	 */
	public function test_方案屬於顯示金額的課程但包含隱藏金額的課程(): void {
		$hidden  = $this->make_course( 'no' );
		$visible = $this->make_course( null, [ 'price' => '5177' ] );
		$bundle  = $this->make_bundle( $visible->get_id() );
		\add_post_meta( $bundle->get_id(), 'pbp_product_ids', (string) $hidden->get_id() );
		$html = $this->render( 'card/bundle-product', $this->reload( $bundle->get_id() ) );

		$this->assertStringContainsString( '6,283', $html );
		$this->assertStringContainsString( '5,177', $html );
		$this->assertStringNotContainsString( '7,391', $html );
	}

	/**
	 * @test
	 * @group edge
	 */
	public function test_外部課程關閉時同樣隱藏且保留連結(): void {
		$course = $this->make_course( 'no', [ 'product_type' => 'external' ] );
		\update_post_meta( $course->get_id(), '_product_url', 'https://example.com/course' );
		$course = $this->reload( $course->get_id() );
		$this->assertInstanceOf( \WC_Product_External::class, $course );

		foreach ( [ 'card/pricing', 'card/single-product', 'course-product/body' ] as $template ) {
			$this->assert_no_amount( $this->render( $template, $course ), "外部課程 {$template}" );
		}
		$this->assertStringContainsString( 'href="https://example.com/course"', $this->render( 'card/single-product', $course ) );
	}

	/**
	 * @test
	 * @group happy
	 */
	public function test_課程列表短代碼與翻頁API不輸出金額(): void {
		$course = $this->make_course( 'no' );
		$params = [ 'include' => (string) $course->get_id() ];

		$this->assert_no_amount( General::pc_courses_callback( $params ), '[pc_courses]' );
		$this->assert_no_amount( General::pc_simple_card_callback( [ 'product_id' => $course->get_id() ] ), '[pc_simple_card]' );

		$request = new \WP_REST_Request( 'GET', '/power-course/courses-shortcode-page' );
		$request->set_query_params( $params );
		$data = \J7\PowerCourse\Api\Shortcode::instance()->get_courses_shortcode_page_callback( $request )->get_data();
		$this->assertSame( 1, $data['data']['total'] );
		$this->assert_no_amount( $data['data']['html'], '課程列表翻頁 API' );
	}

	// ========== WooCommerce 原生位置 ==========

	/**
	 * @test
	 * @group happy
	 */
	public function test_WooCommerce商店迴圈與結構化資料不帶金額(): void {
		$course = $this->make_course( 'no' );

		$this->assertSame( '', $course->get_price_html() );
		$this->assert_no_amount( \do_shortcode( '[products ids="' . $course->get_id() . '"]' ), '[products]' );

		// WC_Brands 的結構化資料 callback 直接讀全域 $post
		$GLOBALS['post'] = \get_post( $course->get_id() );
		$structured      = new \WC_Structured_Data();
		$structured->generate_product_data( $course );
		$data = $structured->get_data()[0] ?? [];
		$this->assertSame( 'Product', $data['@type'] ?? '' );
		$this->assertArrayNotHasKey( 'offers', $data );

		$normal     = $this->make_course( null );
		$structured = new \WC_Structured_Data();
		$structured->generate_product_data( $normal );
		$this->assertArrayHasKey( 'offers', $structured->get_data()[0] ?? [], '未關閉的課程維持原樣' );
	}

	/**
	 * 不是課程的商品即使殘留 meta（例如課程改回一般商品）也不受影響——後台已沒有開關可以改回來
	 *
	 * @test
	 * @group edge
	 */
	public function test_非課程商品不受影響(): void {
		$product = $this->make_course( 'no', [ '_is_course' => 'no' ] );
		$this->assertTrue( CourseUtils::is_price_visible( $product ) );
		$this->assertStringContainsString( '7,391', $product->get_price_html() );
	}

	/**
	 * @test
	 * @group edge
	 */
	public function test_後台畫面仍看得到金額_前台來源的ajax則隱藏(): void {
		$course = $this->make_course( 'no' );

		\set_current_screen( 'edit-product' );
		$this->assertStringContainsString( '7,391', $course->get_price_html(), '後台商品列表必須看得到金額' );

		\add_filter( 'wp_doing_ajax', '__return_true' );
		$_SERVER['HTTP_REFERER'] = \admin_url( 'edit.php?post_type=product' );
		$this->assertStringContainsString( '7,391', $course->get_price_html(), '後台快速編輯必須看得到金額' );

		$_SERVER['HTTP_REFERER'] = \home_url( '/shop/' );
		$this->assertSame( '', $course->get_price_html(), '前台佈景以 admin-ajax 載入商品時應隱藏' );
	}

	// ========== 不影響銷售 ==========

	/**
	 * @test
	 * @group happy
	 */
	public function test_關閉後仍可購買且購物車金額正確(): void {
		$course = $this->make_course( 'no' );
		$this->assertTrue( $course->is_purchasable() );
		$this->assertSame( self::COURSE_PRICE, $course->get_price() );

		\wc_load_cart();
		\WC()->cart->empty_cart();
		$this->assertNotFalse( \WC()->cart->add_to_cart( $course->get_id() ) );
		\WC()->cart->calculate_totals();
		$this->assertSame( (float) self::COURSE_PRICE, (float) \WC()->cart->get_total( 'edit' ) );
		$this->assertStringContainsString( '7,391', \WC()->cart->get_product_price( $course ), '購物車仍要看得到金額' );
	}

	/**
	 * 特價到期後，渲染頁面會把 _price 刷新回原價；隱藏金額不得連帶跳過這個動作
	 *
	 * @test
	 * @group edge
	 * @dataProvider provide_price_templates
	 *
	 * @param string $template 模板
	 */
	public function test_隱藏金額時特價到期仍會刷新回原價( string $template ): void {
		$course = $this->make_course( 'no' );
		$id     = $course->get_id();
		\update_post_meta( $id, '_sale_price', '99' );
		\update_post_meta( $id, '_price', '99' );
		\update_post_meta( $id, '_sale_price_dates_from', time() - 7200 );
		\update_post_meta( $id, '_sale_price_dates_to', time() - 3600 );

		$this->render( $template, $this->reload( $id ) );

		$this->assertSame( self::COURSE_PRICE, $this->reload( $id )->get_price() );
	}

	/**
	 * @return array<string, array{string}>
	 */
	public function provide_price_templates(): array {
		return [
			'課程列表卡片' => [ 'card/pricing' ],
			'單堂購買卡'   => [ 'card/single-product' ],
			'手機 CTA'     => [ 'course-product/body' ],
		];
	}

	// ========== 後台 API / 複製 / 匯入匯出 ==========

	/**
	 * @test
	 * @group happy
	 */
	public function test_後台API回傳開關值且未設定時為yes(): void {
		$api = \J7\PowerCourse\Api\Course::instance();
		$this->assertSame( 'yes', $api->format_course_records( $this->make_course( null ) )['show_course_price'] );
		$this->assertSame( 'no', $api->format_course_records( $this->make_course( 'no' ) )['show_course_price'] );
	}

	/**
	 * @test
	 * @group happy
	 */
	public function test_複製課程會帶到開關(): void {
		$course = $this->make_course( 'no' );
		$bundle = $this->make_bundle( $course->get_id() );

		$new_id = ( new Duplicate() )->process( $course->get_id(), true, true );

		$this->assertNotSame( $course->get_id(), $new_id );
		$this->assertSame( 'no', \get_post_meta( $new_id, 'show_course_price', true ) );
		$this->assertFalse( CourseUtils::is_price_visible( $this->reload( $new_id ) ) );

		$new_bundles = \J7\PowerCourse\BundleProduct\Helper::get_bundle_products( $new_id );
		$this->assertNotEmpty( $new_bundles );
		$this->assertNotSame( $bundle->get_id(), $new_bundles[0]->get_id() );
		$this->assertFalse( CourseUtils::is_price_visible( $new_bundles[0] ), '複製出的方案跟隨新課程' );
	}

	/**
	 * WooCommerce 商品 CSV：勾選「匯出自訂中繼資料」時帶得到，匯入後還原
	 *
	 * @test
	 * @group edge
	 */
	public function test_WooCommerce商品CSV匯出匯入會帶到開關(): void {
		require_once WC_ABSPATH . 'includes/export/class-wc-product-csv-exporter.php';
		require_once WC_ABSPATH . 'includes/import/class-wc-product-csv-importer.php';
		$course = $this->make_course( 'no' );
		\update_post_meta( $course->get_id(), '_sku', 'pc268' );

		foreach ( [ false, true ] as $with_meta ) {
			$exporter = new \WC_Product_CSV_Exporter();
			$exporter->enable_meta_export( $with_meta );
			$exporter->set_product_types_to_export( [ 'simple' ] );
			$exporter->generate_file();
			$csv = $exporter->get_headers_row_file() . $exporter->get_file();
			$this->assertStringContainsString( 'pc268', $csv );
			$this->assertSame( $with_meta, \str_contains( $csv, 'show_course_price' ), '只有勾選匯出中繼資料才會帶到' );
			@\unlink( \wp_upload_dir()['basedir'] . '/' . $exporter->get_filename() ); // phpcs:ignore
		}

		$file = \wp_tempnam( 'pc268' ) . '.csv';
		\file_put_contents( $file, "ID,Name,Meta\n{$course->get_id()},匯入後,yes\n" ); // phpcs:ignore
		$importer = new \WC_Product_CSV_Importer(
			$file,
			[
				'parse'           => true,
				'update_existing' => true,
				'mapping'         => [
					'ID'   => 'id',
					'Name' => 'name',
					'Meta' => 'meta:show_course_price',
				],
			]
		);
		$result = $importer->import();
		\unlink( $file ); // phpcs:ignore

		$this->assertCount( 1, $result['updated'] );
		$this->assertSame( 'yes', \get_post_meta( $course->get_id(), 'show_course_price', true ) );
	}
}
