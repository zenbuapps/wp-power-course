<?php
/**
 * Single Product Card with price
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

if ( ! ( $product instanceof \WC_Product ) ) {
	return;
}

if ( CourseUtils::is_single_course_hidden( $product ) ) {
	return;
}

// 確認是否可以購買 以及還有沒有庫存（與手機固定 CTA 共用同一判準，Issue #282）
$in_stock_and_purchasable = CourseUtils::is_single_course_sellable( $product );

// 購買按鈕文字：每門課程獨立設定（方案 B），fallback 全站設定 → 預設「立即報名」(Enroll now)
$enroll_button_text = \esc_html( CourseUtils::get_enroll_button_text( $product ) );

$purchase_note = \wpautop( $product->get_purchase_note() );
$checkout_url  = \wc_get_checkout_url();
$url           = \add_query_arg(
			[
				'add-to-cart' => $product->get_id(),
			],
			$checkout_url
		);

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
<div class="w-full bg-base-100 shadow-lg rounded p-6%10$s">
	<h6 class="text-base text-base-content font-semibold text-center">%9$s</h6>
	%1$s
	%2$s
	%3$s
	%4$s
	%5$s
	<div class="mt-8 mb-6 text-sm">%6$s</div>
	<div class="flex gap-3">%7$s %8$s</div>
</div>
',
Plugin::load_template( 'divider', null, false ),
$price_block_html,
Plugin::load_template(
	'customer_amount',
	[
		'product' => $product,
	],
	false
	),
Plugin::load_template(
	'stock',
	[
		'product' => $product,
	],
	false
	),
Plugin::load_template(
	'countdown/sales',
	[
		'product' => $product,
	],
	false
	),
$purchase_note,
Plugin::load_template(
	'button',
	[
		'type'     => 'primary',
		'children' => $enroll_button_text,
		'disabled' => ! $in_stock_and_purchasable,
		'class'    => $in_stock_and_purchasable ? 'pc-add-to-cart-link flex-1 text-white' : 'pc-add-to-cart-link flex-1 cursor-not-allowed',
		'href'     => $in_stock_and_purchasable ? $url : '',
	],
	false
),
Plugin::load_template(
	'button/add-to-cart',
	[
		'product'       => $product,
		'children'      => '',
		'type'          => 'primary',
		'outline'       => true,
		'icon'          => 'shopping-bag',
		'shape'         => 'square',
		'wrapper_class' => '[&_a.wc-forward]:tw-hidden',
		'class'         => '',
	],
	false
),
\esc_html__( 'Buy single lesson', 'power-course' ),
$card_class
);
