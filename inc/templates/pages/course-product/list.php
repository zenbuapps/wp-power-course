<?php
/**
 * List item for course product
 */

use J7\PowerCourse\Utils\Base;
use J7\PowerCourse\Utils\Course as CourseUtils;

$default_args = [
	'product'    => $GLOBALS['course'] ?? null,
	'quantity'   => 1,
	'show_price' => true, // 外層卡片是否顯示金額（Issue #268）
];

/**
 * @var array $args
 * @phpstan-ignore-next-line
 */
$args = wp_parse_args( $args, $default_args );

[
	'product'    => $product,
	'quantity'   => $quantity,
	'show_price' => $show_price,
] = $args;

if ( ! ( $product instanceof \WC_Product ) ) {
	return;
}

$regular_price = (float) $product->get_regular_price();

$regular_price_html = $regular_price ? '<del class="tw-block text-xs text-gray-600">NT$' . $regular_price . '</del>' : '';

$product_name = $product->get_name();

$product_image_url = Base::get_image_url_by_product( $product );

// 外層卡片隱藏金額，或這個商品本身就是隱藏金額的課程時，不輸出原價
$regular_price_html = $show_price && CourseUtils::is_price_visible( $product )
? sprintf( /*html*/'<del class="tw-block text-xs text-gray-600">%s</del>', \wc_price( $regular_price ) )
: '';

// 數量標示（含 N=1 也顯示）
$qty_html = sprintf( ' <span class="text-primary font-bold">&#215;%d</span>', (int) $quantity );

printf(
	'
<div class="grid grid-cols-[1fr_2fr] gap-5">
	<div class="group aspect-video rounded overflow-hidden">
		<img class="w-full h-full object-cover group-hover:scale-105 duration-500 transition ease-in-out" src="%1$s" alt="%2$s" loading="lazy" decoding="async">
	</div>
	<div>
		<h6 class="text-sm font-semibold mb-1">%2$s%4$s</h6>
		%3$s
	</div>
</div>',
	$product_image_url,
	$product_name,
	$regular_price_html,
	$qty_html
);
