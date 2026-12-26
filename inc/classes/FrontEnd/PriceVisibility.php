<?php
/**
 * 逐課「前台顯示金額」開關（Issue #268）— WooCommerce 原生輸出位置
 *
 * Power Course 自己的模板由各模板依 CourseUtils::is_price_visible() 決定整個容器要不要輸出；
 * 這裡處理的是課程商品出現在 WooCommerce 原生位置的情況
 * （商店 / 分類頁、[products] 短代碼、商品區塊、相關商品、結構化資料）。
 *
 * 純顯示層：不碰 get_price() / is_purchasable()，購物車、結帳、訂單金額完全不受影響。
 */

declare( strict_types=1 );

namespace J7\PowerCourse\FrontEnd;

use J7\PowerCourse\Utils\Course as CourseUtils;

/**
 * 課程關閉「前台顯示金額」時，移除 WooCommerce 原生位置的金額
 */
final class PriceVisibility {
	use \J7\WpUtils\Traits\SingletonTrait;

	/** Constructor */
	public function __construct() {
		\add_filter( 'woocommerce_get_price_html', [ __CLASS__, 'maybe_hide_price_html' ], 9999, 2 );
		\add_filter( 'woocommerce_structured_data_product', [ __CLASS__, 'maybe_remove_offers' ], 9999, 2 );
	}

	/**
	 * 前台輸出金額 HTML 時，隱藏金額的課程回傳空字串
	 *
	 * WooCommerce 自家模板對空字串都不會輸出容器。
	 *
	 * @param mixed $price_html 金額 HTML
	 * @param mixed $product    商品
	 *
	 * @return mixed
	 */
	public static function maybe_hide_price_html( $price_html, $product ) {
		if ( ! ( $product instanceof \WC_Product ) || ! self::is_frontend_request() ) {
			return $price_html;
		}

		return CourseUtils::is_price_visible( $product ) ? $price_html : '';
	}

	/**
	 * 隱藏金額的課程，結構化資料不帶 offers（內含價格）
	 *
	 * @param mixed $markup  Product 結構化資料
	 * @param mixed $product 商品
	 *
	 * @return mixed
	 */
	public static function maybe_remove_offers( $markup, $product ) {
		if ( \is_array( $markup ) && $product instanceof \WC_Product && ! CourseUtils::is_price_visible( $product ) ) {
			unset( $markup['offers'] );
		}

		return $markup;
	}

	/**
	 * 是否為「給前台訪客看」的請求
	 *
	 * 後台畫面、REST API（後台 SPA 靠 price_html 顯示價格）、排程與 WP-CLI 一律維持原值。
	 * admin-ajax.php 前後台共用（is_admin() 恆為 true），以來源頁區分。
	 *
	 * @return bool
	 */
	private static function is_frontend_request(): bool {
		if ( \defined( 'REST_REQUEST' ) && \REST_REQUEST ) {
			return false;
		}

		if ( \wp_doing_cron() || ( \defined( 'WP_CLI' ) && \WP_CLI ) ) {
			return false;
		}

		if ( ! \is_admin() ) {
			return true;
		}

		$referer = \wp_get_raw_referer();
		return \wp_doing_ajax() && \is_string( $referer ) && ! \str_starts_with( $referer, \admin_url() );
	}
}
