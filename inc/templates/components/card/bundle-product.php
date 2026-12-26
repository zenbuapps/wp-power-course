<?php
/**
 * Bundle product card
 */

use J7\PowerCourse\BundleProduct\Helper;
use J7\PowerCourse\Plugin;
use J7\PowerCourse\Utils\Course as CourseUtils;
use J7\Powerhouse\Domains\Product\Utils\Subscription;

$default_args = [
	'product' => null, // BundleProduct
];

/**
 * @var array $args
 * @phpstan-ignore-next-line
 */
$args = wp_parse_args( $args, $default_args );

/** @var array{product: \WC_Product} $args */
[
	'product' => $product,
] = $args;

$helper = Helper::instance( $product );
if ( ! $helper?->is_bundle_product ) {
	return;
}


$pbp_product_ids  = $helper?->get_product_ids_with_compat() ?? []; // @phpstan-ignore-line
$pbp_quantities   = $helper->get_product_quantities();

$product_name = $product->get_name();

$purchase_note = \wpautop( $product->get_purchase_note() );

$bundle_type_label = $product->get_meta( 'bundle_type_label' );

$is_on_sale      = $product->is_on_sale();
$date_on_sale_to = $product->get_date_on_sale_to()?->date('Y/m/d H:i');

$image_id  = (int) $product->get_image_id();
$image_url = \wp_get_attachment_image_url($image_id, 'full');

// 確認是否可以購買 以及還有沒有庫存
$in_stock_and_purchasable = $product->is_purchasable() && $product->is_in_stock();

// 購買按鈕文字：每門課程獨立設定（方案 B，讀此方案所屬課程），fallback 全站設定 → 預設「立即報名」(Enroll now)
$course_product     = $helper->get_course_product();
$enroll_button_text = \esc_html( CourseUtils::get_enroll_button_text( $course_product ) );

$checkout_url             = \wc_get_checkout_url();
$url                      = \add_query_arg(
	[
		'add-to-cart' => $product->get_id(),
	],
	$checkout_url
);

// Issue #268：方案跟隨所屬課程的「前台顯示金額」開關
$is_price_visible = CourseUtils::is_price_visible( $product );

printf(
	/*html*/'<div class="w-full bg-base-100 shadow-lg rounded%s">',
	$is_price_visible ? '' : ' pc-product-card--no-price'
);

if ($image_url) {
	printf(
	/*html*/'
	<img src="%1$s" alt="%2$s" class="w-full rounded-t" loading="lazy" decoding="async">
	',
	$image_url,
	$product_name
	);
}

echo '<div class="p-6">';

printf(
/*html*/'
  <p class="text-xs text-center mb-1 text-error">%1$s</p>
	<h6 class="text-base text-base-content font-semibold text-center">%2$s</h6>
',
	(string) $bundle_type_label,
	$product_name
);

Plugin::load_template( 'divider' );

printf(
/*html*/'<div class="mb-6 text-sm">%s</div>',
	$purchase_note
);

foreach ( $pbp_product_ids as $pbp_product_id ) :
	if (!is_numeric($pbp_product_id)) {
		continue;
	}
	$pbp_product = \wc_get_product( $pbp_product_id );
	$pbp_qty     = (int) ( $pbp_quantities[ (string) $pbp_product_id ] ?? 1 );
	echo '<div>';
	Plugin::load_template(
		'course-product/list',
		[
			'product'    => $pbp_product,
			'quantity'   => $pbp_qty,
			'show_price' => $is_price_visible,
		]
		);
	echo '</div>';
	Plugin::load_template( 'divider' );
endforeach;

Plugin::load_template(
	'customer_amount',
	[
		'product' => $product,
	]
);

// 「庫存顯示」閘門改讀所屬課程商品的 show_rest_stock（bundle product 上沒有此 meta，
// 唯一的 Switch UI 只會寫到課程商品）；庫存數量仍由 bundle 自身的 _stock 提供。
$course_show_rest_stock = $course_product ? $course_product->get_meta('show_rest_stock') : 'no';

Plugin::load_template(
	'stock',
	[
		'product'         => $product,
		'show_rest_stock' => $course_show_rest_stock,
	]
);



echo '<div class="flex flex-wrap gap-3 justify-between items-end">';

Plugin::load_template(
	'price',
	[
		'product' => $product,
		'size'    => 'small',
	]
);

Plugin::load_template(
'button',
[
	'type'     => 'primary',
	'children' => $enroll_button_text,
	'disabled' => ! $in_stock_and_purchasable,
	'class'    => $in_stock_and_purchasable ? 'pc-add-to-cart-link flex-1 text-white px-0' : 'pc-add-to-cart-link flex-1 cursor-not-allowed',
	'href'     => $in_stock_and_purchasable ? $url : '',
],
);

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
);


echo '</div>';


if ('subscription' === $product->get_type()) {
	$product_meta_data = Subscription::get_meta_data_label( $product );
	if ( ! $is_price_visible ) {
		// 「首次開通費」這項含金額，其餘（扣款期數、試用）照常顯示
		$product_meta_data = array_values(
			array_filter( $product_meta_data, fn( $meta_data ) => ! \str_contains( (string) $meta_data, 'woocommerce-Price-amount' ) )
		);
	}
	echo '<div class="grid grid-cols-2 gap-y-1.5 mt-2">';
	foreach ($product_meta_data as $key => $meta_data) {
		printf(
		/*html*/'<span class="text-gray-500 text-xs %1$s">- %2$s</span>',
		$key % 2 === 0 ? 'text-left' : 'text-right',
		$meta_data
		);
	}
	echo '</div>';
}


if ($is_on_sale && $date_on_sale_to) {
	printf(
	/*html*/'<p class="text-gray-500 text-xs text-center mt-2 mb-0">%s</p>',
	sprintf(
		/* translators: %s: 優惠結束日期時間 */
		\esc_html__( 'Limited-time offer until %s', 'power-course' ),
		\esc_html( $date_on_sale_to )
	)
	);
}

echo '</div>';
echo '</div>';
