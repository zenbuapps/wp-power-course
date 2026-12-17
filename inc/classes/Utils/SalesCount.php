<?php
/**
 * 前台顯示用銷量工具（Issue #269）
 */

declare( strict_types=1 );

namespace J7\PowerCourse\Utils;

/**
 * Class SalesCount
 *
 * 前台「OO 位學員已購買」「已售出 N」顯示的數字 = 真實銷量 + 額外銷量（extra_sales_count）。
 * 額外銷量是每個商品（課程 / 銷售方案）各自的 meta，預設 0 → 未設定的既有站顯示不變。
 *
 * ⚠️ 只用於前台顯示。報表、暢銷排行等統計一律繼續使用 WooCommerce 的真實 total_sales。
 */
abstract class SalesCount {

	/** @var string 額外銷量 meta key */
	public const EXTRA_META_KEY = 'extra_sales_count';

	/**
	 * 取得商品的額外銷量（非負整數，未設定為 0）
	 *
	 * @param \WC_Product $product 商品
	 * @return int
	 */
	public static function get_extra( \WC_Product $product ): int {
		$raw = $product->get_meta( self::EXTRA_META_KEY );
		return self::to_non_negative_int( $raw );
	}

	/**
	 * 取得前台顯示用銷量 = 真實銷量 + 額外銷量
	 *
	 * @param \WC_Product $product 商品
	 * @return int
	 */
	public static function get_display_total( \WC_Product $product ): int {
		return self::to_non_negative_int( $product->get_total_sales() ) + self::get_extra( $product );
	}

	/**
	 * 儲存前正規化：請求有帶 extra_sales_count 時轉成非負整數字串；沒帶就不動（部分更新不覆寫）
	 *
	 * @template TValue
	 * @param array<string, TValue> $meta_data 待儲存的 meta
	 * @return array<string, TValue|string>
	 */
	public static function sanitize_meta( array $meta_data ): array {
		if ( \array_key_exists( self::EXTRA_META_KEY, $meta_data ) ) {
			$meta_data[ self::EXTRA_META_KEY ] = (string) self::to_non_negative_int( $meta_data[ self::EXTRA_META_KEY ] );
		}
		return $meta_data;
	}

	/**
	 * 轉成非負整數；非數字（陣列、物件、文字）一律視為 0
	 *
	 * @param mixed $value 原始值
	 * @return int
	 */
	private static function to_non_negative_int( mixed $value ): int {
		if ( \is_int( $value ) ) {
			return \max( 0, $value );
		}
		if ( \is_float( $value ) || ( \is_string( $value ) && \is_numeric( \trim( $value ) ) ) ) {
			return \max( 0, (int) $value );
		}
		return 0;
	}
}
