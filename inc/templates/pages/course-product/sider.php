<?php
/**
 * Sidebar for course product
 */

use J7\PowerCourse\Plugin;
use J7\PowerCourse\BundleProduct\Helper;

$default_args = [
	'product' => $GLOBALS['course'] ?? null,
];

/**
 * @var array $args
 * @phpstan-ignore-next-line
 */
$args = wp_parse_args( $args, $default_args );

[
	'product' => $product,
] = $args;

if ( ! ( $product instanceof \WC_Product ) ) {
	return;
}

// 檢查 enable_bundles_sticky
$enable_bundles_sticky = $product->get_meta( 'enable_bundles_sticky' ) === 'yes';

// md（Powerhouse 斷點 810px）以下右欄排到主欄下方，左右內距要跟主欄（px-4，16px）一致，購買卡才會與標題、頁籤對齊；
// md 以上維持 px-2。樣式寫在這裡而不是加 Tailwind class：class 由 Powerhouse 的 CSS 提供，新 class 需要 Powerhouse 重建。
// 選擇器加 #tw（前台 <html id="tw">）是為了蓋過 Powerhouse 的 `#tw .px-2`
?>
<style>
	@media (max-width: 809.98px) {
		#tw #course-pricing {
			padding-left: 1rem;
			padding-right: 1rem;
		}
	}
</style>
<?php
printf(
/*html*/'<div id="course-pricing" class="w-full md:!w-[24rem] flex flex-col gap-6 px-2 %s">
',
$enable_bundles_sticky ? 'md:h-[calc(100vh-8rem)] overflow-y-auto md:sticky md:top-[8rem] ' : ''
);

Plugin::load_template( 'card/single-product' );

// 外部課程不顯示銷售方案
$is_external = $product instanceof \WC_Product_External;
if ( ! $is_external ) {
	// Issue #260：get_visible_bundle_products() 已濾掉非 publish 與「上線時間尚未到點」的方案
	$linked_products = Helper::get_visible_bundle_products( (int) $product->get_id() );
	foreach ( $linked_products as $linked_product ) {
		/** @var WC_Product $linked_product */
		Plugin::load_template(
			'card/bundle-product',
			[
				'product' => $linked_product,
			]
			);
		continue;
	}
}


echo '</div>';
