<?php
/**
 * 外部課程 Sidebar 卡片
 * 取代一般課程的 single-product-sale.php
 * CTA 按鈕直接導向外部連結，不走購物車流程
 */

use J7\PowerCourse\Plugin;
use J7\PowerCourse\Utils\Course as CourseUtils;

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

if ( ! ( $product instanceof \WC_Product_External ) ) {
	return;
}

$product_url = $product->get_product_url();
$button_text = $product->get_button_text() ?: \__( 'Visit course', 'power-course' );
$has_url     = ! empty( $product_url );

// Issue #268：課程關閉「前台顯示金額」時，price 模板不輸出，連外層間距一起拿掉
$price_html       = (string) Plugin::load_template(
	'price',
	[
		'product' => $product,
	],
	false
);
$price_block_html = '' === \trim( $price_html ) ? '' : sprintf( /*html*/'<div class="mt-8">%s</div>', $price_html );
$card_class       = CourseUtils::is_price_visible( $product ) ? '' : ' pc-product-card--no-price';

printf(
/*html*/'
<div class="w-full bg-base-100 shadow-lg rounded p-6%5$s">
	<h6 class="text-base text-base-content font-semibold text-center">%1$s</h6>
	%2$s
	%3$s
	<div class="mt-8">
		%4$s
	</div>
</div>
',
	\esc_html( $button_text ),
	Plugin::load_template( 'divider', null, false ),
	$price_block_html,
	$has_url
		? sprintf(
			/*html*/'<a href="%1$s" target="_blank" rel="noopener noreferrer" class="pc-btn pc-btn-primary text-white w-full text-center block">%2$s</a>',
			\esc_url( $product_url ),
			\esc_html( $button_text )
		)
		: sprintf(
			/*html*/'<button disabled class="pc-btn pc-btn-primary text-white w-full cursor-not-allowed opacity-50">%s</button>',
			\esc_html( $button_text )
		),
	$card_class
);
