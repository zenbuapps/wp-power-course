<?php
/**
 * Price component
 */

use J7\PowerCourse\Utils\Course as CourseUtils;
use J7\Powerhouse\Domains\Product\Utils\CRUD;

$default_args = [
	'product' => null,
	'size'    => 'large',
];

/**
 * @var array $args
 * @phpstan-ignore-next-line
 */
$args = wp_parse_args( $args, $default_args );

[
	'product' => $product,
	'size'    => $size,
] = $args;

if ( ! ( $product instanceof \WC_Product ) ) {
	return;
}

// 隱藏金額時也必須呼叫：CRUD::get_price_html() 會在特價到期後把 _price 刷新回原價，
// 跳過它會讓購物車繼續沿用過期特價（Issue #268：不得影響購買與結帳）
$price_html = CRUD::get_price_html( $product );

// Issue #268：隱藏時整個容器不輸出，不留空 div
if ( ! CourseUtils::is_price_visible( $product ) ) {
	return;
}

echo '<div class="pc-price-html">';
echo $price_html;
echo '</div>';
