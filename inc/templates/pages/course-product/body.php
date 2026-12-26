<?php
/**
 * Course Product > body
 */

use J7\PowerCourse\BundleProduct\Helper;
use J7\PowerCourse\Plugin;
use J7\PowerCourse\Utils\Course as CourseUtils;
use J7\PowerCourse\Utils\User as UserUtils;
use J7\PowerCourse\Resources\Course\Limit;
use J7\PowerCourse\Resources\Chapter\Utils\Utils as ChapterUtils;
use J7\Powerhouse\Domains\Product\Utils\CRUD;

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

$product_id          = $product->get_id();
$classroom_permalink = CourseUtils::get_classroom_permalink($product_id);
$is_external         = $product instanceof \WC_Product_External;

// inline min-width: 0 覆蓋 flex item 預設的 min-width: auto，
// 避免內部 swiper-wrapper 動態 inline width 反向把 flex item 撐到極大值
// （Issue #10 多影片試看 swiper 的循環依賴防護）。
// 用 inline style 而非 Tailwind min-w-0 utility，避免依賴主題層級 Tailwind 是否 build 該 utility。
echo '<div class="flex-1 px-4 md:px-0" style="min-width:0;">';
echo '<div class="mb-12">';

// 外部課程沒有「已購買」概念，跳過已購提示
$is_avl = ! $is_external && CourseUtils::is_avl( $product->get_id() );
if ( $is_avl ) {
	Plugin::load_template(
		'alert',
	[
		'type'    => 'info',
		'message' => esc_html__( 'You have already purchased this course', 'power-course' ),
		'buttons' => $classroom_permalink ? sprintf(
			/*html*/'<a  href="%1$s" target="_blank" class="pc-btn pc-btn-sm pc-btn-primary text-white">%2$s</a>',
				$classroom_permalink,
				esc_html__( 'Go to classroom', 'power-course' )
				) : '',
		] // phpcs:ignore
	);
}



// 外部課程（WC_Product_External）沒有站內章節、學員、觀看期限與開課時間，
// 這些統計項對外部課程無真實資料，故整塊「課程資訊」區域直接不渲染（Issue #219 站長決策）。
// 站內課程維持原有「建立 6 項 → 依 show_* 過濾 → 非空才渲染標題」的逐項開關行為。
if ( ! $is_external ) {
	$course_schedule_in_timestamp = $product->get_meta( 'course_schedule' );
	$course_schedule              = $course_schedule_in_timestamp ? \wp_date(
				'Y/m/d H:i',
				(int) $course_schedule_in_timestamp
			) : esc_html__( 'Not set', 'power-course' );
	$course_hour                  = (int) $product->get_meta( 'course_hour' );
	$course_minute                = (int) $product->get_meta( 'course_minute' );

	$count_all_chapters = count( ChapterUtils::get_flatten_post_ids( $product->get_id() ) );

	$total_student = ( UserUtils::count_student( $product->get_id() ) ) + ( (int) $product->get_meta( 'extra_student_count' ) );
	$limit_labels  = Limit::instance($product)->get_limit_label();

	$items = [
		[
			'icon'     => 'check',
			'label'    => esc_html__( 'All chapters published', 'power-course' ),
			'value'    => '',
			'disabled' => !\wc_string_to_bool( (string) $product->get_meta( 'show_course_complete' ) ?: 'no'),
		],
		[
			'icon'     => 'calendar',
			'label'    => esc_html__( 'Course start time', 'power-course' ),
			'value'    => $course_schedule,
			'disabled' => !\wc_string_to_bool( (string) $product->get_meta( 'show_course_schedule' ) ?: 'yes'),
		],
		[
			'icon'     => 'clock',
			'label'    => esc_html__( 'Course duration', 'power-course' ),
			'value'    => sprintf(
				/* translators: 1: 課程小時數, 2: 課程分鐘數 */
				esc_html__( '%1$s hours %2$s minutes', 'power-course' ),
				$course_hour,
				$course_minute
			),
			'disabled' => !\wc_string_to_bool( (string) $product->get_meta( 'show_course_time' ) ?: 'yes'),
		],
		[
			'icon'     => 'list',
			'label'    => esc_html__( 'Chapter count', 'power-course' ),
			'value'    => sprintf(
				/* translators: %s: 章節數量 */
				esc_html__( '%s chapters', 'power-course' ),
				$count_all_chapters
			),
			'disabled' => !\wc_string_to_bool( (string) $product->get_meta( 'show_course_chapters' ) ?: 'yes'),
		],
		[
			'icon'     => 'eye',
			'label'    => esc_html__( 'Watch time', 'power-course' ),
			'value'    => "{$limit_labels->type} {$limit_labels->value}",
			'disabled' => !\wc_string_to_bool( (string) $product->get_meta( 'show_course_limit' ) ?: 'yes'),
		],
		[
			'icon'     => 'team',
			'label'    => esc_html__( 'Students', 'power-course' ),
			'value'    => sprintf(
				/* translators: %s: 學員人數 */
				esc_html__( '%s students', 'power-course' ),
				$total_student
			),
			'disabled' => !\wc_string_to_bool( (string) $product->get_meta( 'show_total_student' ) ?: 'yes'),
		],
	];

	$items = array_filter($items, fn( $item ) => !( $item['disabled'] ));

	if ($items) {
		Plugin::load_template(
		'typography/title',
		[
			'value' => esc_html__( 'Course information', 'power-course' ),
			'class' => 'mb-8 text-xl font-normal text-base-content',
		]
		);

		Plugin::load_template(
				'course-product/info',
				$items
			);

	}
}
// echo '<div class="mt-8 flex items-end gap-4">';
// Plugin::load_template(
// 'countdown',
// [
// 'type'       => 'lg',
// 'item_class' => '',
// ]
// );
// echo '<h2>後課程即將停賣</h2>';
// echo '</div>';

echo '</div>';
// Announcements (Issue #6)
Plugin::load_template( 'course-product/announcement', null, true, true );
// Tabs
Plugin::load_template( 'course-product/tabs', null, true, true );
// Footer
Plugin::load_template( 'course-product/footer', null, true, true );
echo '</div>';

// 是否啟用 enable_mobile_fixed_cta
$enable_mobile_fixed_cta = $product->get_meta( 'enable_mobile_fixed_cta' ) === 'yes';

if (!$enable_mobile_fixed_cta) {
	return;
}

// Issue #266：站長可選擇手機 CTA 是否顯示價格；未設定視同顯示，維持既有行為
// Issue #268：課程層級的「前台顯示金額」關閉時一併蓋過
$show_mobile_fixed_cta_price = CourseUtils::is_price_visible( $product ) && $product->get_meta( 'show_mobile_fixed_cta_price' ) !== 'no';

// 添加固定在底部的mobile元素
$price_html = CRUD::get_price_html( $product );

// 價格區塊：隱藏時整個 <div class="pc-price-html"> 不輸出（而非留空 div），
// 按鈕 / 連結本身的 flex-1 會自然撐滿整列；同時在最外層容器補上
// pc-mobile-cta--no-price 標記 class，方便主題 CSS 與測試針對（有價格時不加）。
$price_block_html = '';
$cta_box_class    = ' pc-mobile-cta--no-price';
if ( $show_mobile_fixed_cta_price ) {
	$price_block_html = sprintf( /*html*/'<div class="pc-price-html">%s</div>', $price_html );
	$cta_box_class    = '';
}

if ( $is_external ) {
	// 外部課程：CTA 導向外部連結
	$external_product_url = $product->get_product_url();
	$external_button_text = $product->get_button_text() ?: esc_html__( 'Visit course', 'power-course' );
	$has_external_url     = ! empty( $external_product_url );

	printf(
	/*html*/'
<div class="p-4 md:hidden tw-fixed bottom-0 left-0 right-0 w-full bg-white border-t border-solid border-x-0 border-b-0 border-gray-200 z-50%1$s">
	<div class="container mx-auto flex items-center justify-between gap-4">
		%2$s
		%3$s
	</div>
</div>
',
		$cta_box_class,
		$price_block_html,
		$has_external_url
			? sprintf(
				/*html*/'<a href="%1$s" target="_blank" rel="noopener noreferrer" class="flex-1 pc-btn pc-btn-primary text-white cursor-pointer text-center">%2$s</a>',
				\esc_url( $external_product_url ),
				\esc_html( $external_button_text )
			)
			: sprintf(
				/*html*/'<button disabled class="flex-1 pc-btn pc-btn-primary text-white cursor-not-allowed opacity-50">%s</button>',
				\esc_html( $external_button_text )
			)
	);
} else {
	// 站內課程：一般購物流程
	//
	// Issue #262：CTA 必須反映真實銷售狀態，避免「看起來還能報名、點下去卻買不到」。
	// 判準與桌機側欄的 components/button/add-to-cart.php 一致（is_purchasable + is_in_stock），
	// 並額外過濾掉已下線 / 尚未到上線時間的方案（Issue #260）。
	//
	// Issue #282：沒有可售方案時，是否改賣課程本體只看「單堂課是否開放販售」，
	// 與側欄「購買單堂課」卡片共用 CourseUtils::is_single_course_sellable()。
	// 方案全數下線不代表整門課停售——站長要停賣單堂課，是用 hide_single_course 表達。
	$sellable_bundles = array_filter(
		Helper::get_visible_bundle_products( (int) $product->get_id() ),
		fn( \WC_Product $bundle ) => Helper::is_sellable( $bundle )
	);

	// 購買按鈕文字：每門課程獨立設定（方案 B），fallback 全站設定 → 預設「立即報名」(Enroll now)
	$enroll_button_text = \esc_html( CourseUtils::get_enroll_button_text( $product ) );

	if ( $sellable_bundles ) {
		// 有可售方案 → 錨到側欄方案區塊（該區塊只渲染 visible 方案，錨過去必定看得到內容）
		$cta_html = sprintf(
			/*html*/'<a href="#course-pricing" class="flex-1 pc-btn pc-btn-primary text-white cursor-pointer text-center">%s</a>',
			$enroll_button_text
		);
	} elseif ( CourseUtils::is_single_course_sellable( $product ) ) {
		// 沒有可售方案，但單堂課開放販售 → 直接把課程商品本體加入購物車並進結帳
		$cta_html = sprintf(
			/*html*/'<a href="%1$s" class="flex-1 pc-btn pc-btn-primary text-white cursor-pointer text-center">%2$s</a>',
			\esc_url( \add_query_arg( 'add-to-cart', $product->get_id(), \wc_get_checkout_url() ) ),
			$enroll_button_text
		);
	} else {
		// 沒有可售方案，且單堂課已隱藏 / 缺貨 / 不可購買 → 不可點的 disabled 狀態
		$cta_html = sprintf(
			/*html*/'<button disabled class="flex-1 pc-btn pc-btn-primary text-white cursor-not-allowed opacity-50">%s</button>',
			\esc_html__( 'Enrollment unavailable', 'power-course' )
		);
	}

	printf(
	/*html*/'
<div class="p-4 md:hidden tw-fixed bottom-0 left-0 right-0 w-full bg-white border-t border-solid border-x-0 border-b-0 border-gray-200 z-50%1$s">
	<div class="container mx-auto flex items-center justify-between gap-4">
		%2$s
		%3$s
	</div>
</div>
',
	$cta_box_class,
	$price_block_html,
	$cta_html
	);
}
