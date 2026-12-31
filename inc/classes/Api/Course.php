<?php

declare( strict_types=1 );

namespace J7\PowerCourse\Api;

use J7\WpUtils\Classes\ApiBase;
use J7\PowerCourse\Admin\Product as AdminProduct;
use J7\PowerCourse\Plugin;
use J7\PowerCourse\Resources\Chapter\Utils\Utils as ChapterUtils;
use J7\PowerCourse\Resources\Chapter\Core\CPT as ChapterCPT;
use J7\PowerCourse\Utils\Course as CourseUtils;
use J7\WpUtils\Classes\WC;
use J7\WpUtils\Classes\WP;
use J7\WpUtils\Classes\General;
use J7\PowerCourse\Resources\Course\LifeCycle;
use J7\PowerCourse\Resources\Course\Limit;
use J7\PowerCourse\BundleProduct\Helper;
use J7\Powerhouse\Domains\Product\Utils\CRUD;
use J7\PowerCourse\Utils\Subscription as SubscriptionUtils;
use J7\PowerCourse\Utils\ElementorMeta;
use J7\PowerCourse\Utils\SalesCount;

/** Course API */
final class Course extends ApiBase {
	use \J7\WpUtils\Traits\SingletonTrait;
	use Course\UserTrait;

	/**
	 * 站內課程的商品子類型
	 *
	 * 這些類型只影響定價模式，不需要切換 WC_Product class，
	 * 因此走一般的 meta_data 儲存流程、不需要 confirm_type_change 旗標。
	 * external 不在此列——它需要換成 WC_Product_External，屬於破壞性切換。
	 *
	 * @var array<int, string>
	 */
	private const INLINE_PRODUCT_TYPES = [ 'simple', 'subscription' ];

	/**
	 * Namespace
	 *
	 * @var string
	 */
	protected $namespace = 'power-course';

	/**
	 * APIs
	 *
	 * @var array
	 * - endpoint: string
	 * - method: 'get' | 'post' | 'patch' | 'delete'
	 * - permission_callback : callable
	 * @phpstan-ignore-next-line
	 */
	protected $apis = [
		[
			'endpoint' => 'courses',
			'method'   => 'get',
		],
		[
			'endpoint' => 'courses/(?P<id>\d+)',
			'method'   => 'get',
		],
		[
			'endpoint' => 'courses',
			'method'   => 'post',
		],
		[
			'endpoint' => 'courses/(?P<id>\d+)',
			'method'   => 'post',
		],
		[
			'endpoint' => 'courses',
			'method'   => 'delete',
		],
		[
			'endpoint' => 'courses/(?P<id>\d+)',
			'method'   => 'delete',
		],
		[
			'endpoint' => 'courses/terms',
			'method'   => 'get',
		],
		[
			'endpoint' => 'courses/options',
			'method'   => 'get',
		],
		// ▼ User 相關，放在 UserTrait
		[
			'endpoint' => 'courses/student-logs',
			'method'   => 'get',
		],
		[
			'endpoint' => 'courses/add-students',
			'method'   => 'post',
		],
		[
			'endpoint' => 'courses/remove-students',
			'method'   => 'post',
		],
		[
			'endpoint' => 'courses/update-students',
			'method'   => 'post',
		],
	];

	/**
	 * Constructor.
	 */
	public function __construct() {
		parent::__construct();
		\add_filter( 'wp_kses_allowed_html', [ $this, 'extend_wpkses_post_tags' ], 10, 2 );
	}

	/**
	 * 擴展 WordPress 內容安全政策，允許在特定上下文中使用 iframe 標籤。
	 *
	 * 此方法修改了 WordPress 允許的 HTML 標籤列表，專門針對 'product' 上下文，允許在產品描述等地方使用 iframe 標籤。
	 * 這使得用戶可以嵌入例如視頻等外部內容。此方法應該與 'wp_kses_allowed_html' 過濾器一起使用。
	 *
	 * @param array  $tags    原始允許的 HTML 標籤和屬性的列表。
	 * @param string $context 使用場景的上下文標識符。
	 *
	 * @return array 修改後的標籤和屬性列表。
	 * @phpstan-ignore-next-line
	 */
	public function extend_wpkses_post_tags( $tags, $context ) {

		if ( 'post' === $context ) {
			$tags['iframe'] = [
				'src'             => true,
				'height'          => true,
				'width'           => true,
				'frameborder'     => true,
				'allowfullscreen' => true,
			];
		}
		return $tags;
	}

	/**
	 * Get courses callback
	 * 當商品是 "課程" 時，才會被抓出來
	 *
	 * @param \WP_REST_Request $request Request.
	 *
	 * @return \WP_REST_Response
	 */
	public function get_courses_callback( $request ) { // phpcs:ignore

		$params = $request->get_query_params();

		$params = WP::sanitize_text_field_deep( $params, false );

		$default_args = [
			// Issue #256：後台管理列表補上 future（排程中）與 private（私密），避免排程/私密課程消失
			'status'         => [ 'publish', 'draft', 'future', 'private' ],
			'paginate'       => true,
			'posts_per_page' => 10,
			'paged'          => 1,
			'orderby'        => 'date',
			'order'          => 'DESC',
			'meta_key'       => '_is_course',
			'meta_value'     => 'yes',
		];

		$args = \wp_parse_args(
			$params,
			$default_args,
		);

		// if ( isset( $args['price_range'] ) ) {
		// $args['meta_query'] = [
		// 'relation' => 'AND',
		// [
		// 'key'     => '_price',                                // 價格自定義欄位
		// 'value'   => $args['price_range'], // 設定價格範圍
		// 'compare' => 'BETWEEN',                               // 在此範圍之間
		// 'type'    => 'DECIMAL',                               // 處理為數值
		// ],
		// ];
		// unset( $args['price_range'] );
		// }

		/** @var object{total:int, max_num_pages:int, products:array<int, \WC_Product>} */
		$results     = \wc_get_products( $args );
		$total       = $results->total;
		$total_pages = $results->max_num_pages;

		$products = $results->products;

		$formatted_products = array_values(array_map( [ $this, 'format_course_base_records' ], $products ));

		$response = new \WP_REST_Response( $formatted_products );

		// set pagination in header
		$response->header( 'X-WP-Total', (string) $total );
		$response->header( 'X-WP-TotalPages', (string) $total_pages );

		return $response;
	}


	/**
	 * Get single course callback
	 *
	 * @param \WP_REST_Request $request Request.
	 *
	 * @return \WP_REST_Response
	 */
	public function get_courses_with_id_callback( $request ) { // phpcs:ignore
		$id = $request['id'] ?? null;

		if (!$id) {
			return new \WP_REST_Response(
				[
					'message' => 'id is required',
				],
				400
				);
		}

		$product = \wc_get_product( $id );

		if (!$product) {
			return new \WP_REST_Response(
				[
					'message' => 'product not found',
				],
				404
				);
		}

		$formatted_product = $this->format_course_records( $product );

		$response = new \WP_REST_Response( $formatted_product );

		return $response;
	}

	/**
	 * Format course records
	 *
	 * @see https://www.businessbloomer.com/woocommerce-easily-get-product-info-title-sku-desc-product-object/
	 *
	 * @param \WC_Product $product Product.
	 *
	 * @return array<string, mixed>
	 */
	public function format_course_records( $product ) { // phpcs:ignore

		$base_array = $this->format_course_base_records( $product );

		$chapters = array_values(
			\get_children(
				[
					'post_parent' => $product->get_id(),
					'post_type'   => ChapterCPT::POST_TYPE,
					'numberposts' => - 1,
					'post_status' => 'any',
					'orderby'     => 'menu_order',
					'order'       => 'ASC',
				]
			)
		);
		// @phpstan-ignore-next-line
		$chapters = array_values(array_map( [ ChapterUtils::class, 'format_chapter_details' ], $chapters ));

		$children = (bool) $chapters ? [
			'chapters' => $chapters,
		] : [];

		$bundle_ids = Helper::get_bundle_products( $product->get_id(), true);

		$limit = Limit::instance($product);

		// Issue #235：課程切換 Modal 需要的影響清單欄位
		global $wpdb;
		$course_table  = $wpdb->prefix . Plugin::COURSE_TABLE_NAME;
		// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- $course_table 來自類別常數，非使用者輸入
		$student_count = (int) $wpdb->get_var(
			$wpdb->prepare(
				// phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared -- $course_table 來自類別常數，非使用者輸入
				"SELECT COUNT(DISTINCT user_id) FROM {$course_table} WHERE post_id = %d",
				$product->get_id()
			)
		);
		$chapter_count = count( ChapterUtils::get_flatten_post_ids( $product->get_id() ) );

		$extra_array = [
			'student_count'                 => $student_count,
			'chapter_count'                 => $chapter_count,
			'purchase_note'                 => $product->get_purchase_note(),
			'description'                   => $product->get_description(),
			'short_description'             => $product->get_short_description(),
			'upsell_ids'                    => array_map( 'strval', $product->get_upsell_ids() ),
			'cross_sell_ids'                => array_map( 'strval', $product->get_cross_sell_ids() ),
			'attributes'                    => WC::get_product_attribute_array( $product ),

			'qa_list'                       => (array) $product->get_meta( 'qa_list' ),
			'limit_type'                    => $limit->limit_type,
			'limit_value'                   => $limit->limit_value,
			'limit_unit'                    => $limit->limit_unit,
			'is_popular'                    => (string) $product->get_meta( 'is_popular' ),
			'is_featured'                   => (string) $product->get_meta( 'is_featured' ),
			'show_join'                   => (string) $product->get_meta( 'show_join' ),
			'show_review'                   => (string) $product->get_meta( 'show_review' ),
			'reviews_allowed'               => (bool) $product->get_reviews_allowed(),
			'show_description_tab'          => (string) $product->get_meta( 'show_description_tab' ) ?: 'yes',
			'show_chapter_tab'              => (string) $product->get_meta( 'show_chapter_tab' ) ?: 'yes',
			'show_qa_tab'                   => (string) $product->get_meta( 'show_qa_tab' ) ?: 'yes',
			'show_review_tab'               => (string) $product->get_meta( 'show_review_tab' ) ?: 'yes',
			'show_review_list'              => (string) $product->get_meta( 'show_review_list' ) ?: 'yes',
			'show_course_complete'          => (string) $product->get_meta( 'show_course_complete' ) ?: 'no',
			'show_course_schedule'          => (string) $product->get_meta( 'show_course_schedule' ) ?: 'yes',
			'show_course_time'              => (string) $product->get_meta( 'show_course_time' ) ?: 'yes',
			'show_course_chapters'          => (string) $product->get_meta( 'show_course_chapters' ) ?: 'yes',
			'show_course_limit'             => (string) $product->get_meta( 'show_course_limit' ) ?: 'yes',
			'show_total_student'            => (string) $product->get_meta( 'show_total_student' ) ?: 'yes',
			'enable_comment'                => (string) $product->get_meta( 'enable_comment' ) ?: 'yes',
			'enable_linear_viewing'         => (string) $product->get_meta( 'enable_linear_viewing' ) ?: 'no',
			'hide_single_course'            => (string) $product->get_meta( 'hide_single_course' ) ?: 'no',
			// Issue #268：前台是否顯示金額，未設定視同顯示
			'show_course_price'             => (string) $product->get_meta( 'show_course_price' ) ?: 'yes',
			'enable_bundles_sticky'         => (string) $product->get_meta( 'enable_bundles_sticky' ) ?: 'no',
			'enable_mobile_fixed_cta'       => (string) $product->get_meta( 'enable_mobile_fixed_cta' ) ?: 'no',
			'show_mobile_fixed_cta_price'   => (string) $product->get_meta( 'show_mobile_fixed_cta_price' ) ?: 'yes',
			'show_stock_quantity'           => (string) $product->get_meta( 'show_stock_quantity' ) ?: 'no',
			'show_customer_amount'          => (string) $product->get_meta( 'show_customer_amount' ) ?: 'no',
			'show_total_sales'              => (string) $product->get_meta( 'show_total_sales' ) ?: 'no',
			'show_rest_stock'               => (string) $product->get_meta( 'show_rest_stock' ) ?: 'no',
			'extra_student_count'           => (int) $product->get_meta( 'extra_student_count' ),
			// 前台顯示用額外銷量（Issue #269），前台顯示 = 真實銷量 + 此值
			SalesCount::EXTRA_META_KEY      => SalesCount::get_extra( $product ),
			'feature_video'                 => $product->get_meta( 'feature_video' ) ?: [
				'type' => 'none',
				'id'   => '',
				'meta' => [],
			],
			'trial_video'                   => $this->get_legacy_trial_video( $product ),
			'trial_videos'                  => $this->get_normalized_trial_videos( $product ),
			// bundle product
			'bundle_ids'                    => $bundle_ids,
		] + SubscriptionUtils::get_normalized_meta( $product ) + [
			'editor'                        => (string) $product->get_meta( 'editor' ) ?: 'power-editor',

		] + $children;

		return array_merge(
			$base_array,
			$extra_array,
		);
	}

	/**
	 * Format course base records
	 *
	 * @see https://www.businessbloomer.com/woocommerce-easily-get-product-info-title-sku-desc-product-object/
	 *
	 * @param \WC_Product $product Product.
	 *
	 * @return array<string, mixed>
	 */
	public function format_course_base_records( $product ) { // phpcs:ignore

		// @phpstan-ignore-next-line
		if ( ! ( $product instanceof \WC_Product ) ) {
			return [];
		}

		$date_created  = $product->get_date_created();
		$date_modified = $product->get_date_modified();

		$image_id          = $product->get_image_id();
		$gallery_image_ids = $product->get_gallery_image_ids();

		$image_ids = $image_id ? [ $image_id, ...$gallery_image_ids ] : [];
		$images    = $image_ids ? array_map( [ WP::class, 'get_image_info' ], $image_ids ) : [];

		$low_stock_amount = ( '' === $product->get_low_stock_amount() ) ? null : $product->get_low_stock_amount();

		$chapters = array_values(
			\get_children(
				[
					'post_parent' => $product->get_id(),
					'post_type'   => ChapterCPT::POST_TYPE,
					'numberposts' => - 1,
					'post_status' => 'any',
					'orderby'     => 'menu_order',
					'order'       => 'ASC',
				]
			)
		);
		// @phpstan-ignore-next-line
		$chapters = array_values(array_map( [ ChapterUtils::class, 'format_chapter_details' ], $chapters ));
		// 把子章節的時間加總
		/** @var array<int, array<string, mixed>> $chapters */
		$course_length = array_reduce(
			$chapters,
			function ( $acc, $chapter ) {
				/** @var array<int, array<string, mixed>> $sub_chapters */
				$sub_chapters       = $chapter['chapters'] ?? [];
				$sub_chapter_length = array_reduce(
					$sub_chapters,
					function ( $acc, $sub_chapter ) {
						return $acc + (int) $sub_chapter['chapter_length'];
					},
					0
					);
				return $acc + $sub_chapter_length;
			},
			0
			);

		$regular_price = $product->get_regular_price();
		$sale_price    = $product->get_sale_price();
		$price_html    = CRUD::get_price_html($product);
		$product_id    = $product->get_id();
		$categories    = Product::format_terms(
			[
				'taxonomy'   => 'product_cat',
				'object_ids' => $product_id,
			]
			);
		$category_ids  = array_column( $categories, 'id' );
		$tags          = Product::format_terms(
			[
				'taxonomy'   => 'product_tag',
				'object_ids' => $product_id,
			]
			);
		$tag_ids       = array_column( $tags, 'id' );

		// Issue #203: 空值回 null，避免前端 dayjs 把 0 誤解為 1970-01-01
		$date_from      = $product->get_date_on_sale_from();
		$date_to        = $product->get_date_on_sale_to();
		$timestamp_from = $date_from ? (int) $date_from->getTimestamp() : null;
		$timestamp_to   = $date_to ? (int) $date_to->getTimestamp() : null;
		$sale_date_range = ( null === $timestamp_from && null === $timestamp_to )
		? null
		: [ $timestamp_from, $timestamp_to ];

		$base_array = [
			// Get Product General Info
			'id'                 => (string) $product_id,
			'type'               => $product->get_type(),
			'name'               => $product->get_name(),
			'slug'               => $product->get_slug(),
			'date_created'       => $date_created?->date( 'Y-m-d H:i:s' ),
			'date_modified'      => $date_modified?->date( 'Y-m-d H:i:s' ),
			// Issue #256：排程課程（future）的預計上架時間即其 post_date（get_date_created 回傳值）；非 future 為 null
			'date_publish'       => ( 'future' === $product->get_status() ) ? $date_created?->date( 'Y-m-d H:i:s' ) : null,
			'status'             => $product->get_status(),
			'featured'           => $product->get_featured(),
			'catalog_visibility' => $product->get_catalog_visibility(),
			'sku'                => $product->get_sku(),
			'menu_order'         => (int) $product->get_menu_order(),
			// Issue #237: 統一以 'yes'/'no' 字串回傳，對齊 _virtual post_meta 在 DB 的格式，
			// 並與 manage_stock / backorders_allowed / backordered / sold_individually
			// 等相鄰欄位的 wc_bool_to_string 處理一致。
			'virtual'            => \wc_bool_to_string( $product->get_virtual() ),
			'downloadable'       => $product->get_downloadable(),
			'permalink'          => \get_permalink( $product->get_id() ),
			'edit_url'           => \get_edit_post_link( $product->get_id(), 'raw' ) ?? '',
			'custom_rating'      => CourseUtils::get_custom_rating( $product ), // 沒設定過回 null，存成 0 回 0（Issue #452）
			'extra_review_count' => (int) $product->get_meta('extra_review_count'),

			// Get Product Prices
			'price_html'         => $price_html,
			'regular_price'      => $regular_price,
			'sale_price'         => $sale_price,
			'on_sale'            => $product->is_on_sale(),
			'sale_date_range'    => $sale_date_range,
			'date_on_sale_from'  => $timestamp_from,
			'date_on_sale_to'    => $timestamp_to,
			'total_sales'        => $product->get_total_sales(),

			// Get Product Stock
			'stock'              => $product->get_stock_quantity(),
			'stock_status'       => $product->get_stock_status(),
			'manage_stock'       => \wc_bool_to_string( $product->get_manage_stock() ),
			'stock_quantity'     => $product->get_stock_quantity(),
			'backorders'         => $product->get_backorders(),
			'backorders_allowed' => \wc_bool_to_string( $product->backorders_allowed() ),
			'backordered'        => \wc_bool_to_string( $product->is_on_backorder() ),
			'low_stock_amount'   => $low_stock_amount,
			'sold_individually'  => \wc_bool_to_string( $product->is_sold_individually() ),

			// Get Product Taxonomies
			'category_ids'       => $category_ids,

			'categories'         => Product::format_terms(
				[
					'taxonomy'   => 'product_cat',
					'object_ids' => $product_id,
				]
				),
			'tags'               => Product::format_terms(
				[
					'taxonomy'   => 'product_tag',
					'object_ids' => $product_id,
				]
				),
			'tag_ids'            => $tag_ids,
			// Get Product Images
			'images'             => $images,
			'is_course'          => (string) $product->get_meta( '_' . AdminProduct::PRODUCT_OPTION_NAME ),
			'is_free'            => (string) $product->get_meta( 'is_free' ),
			'qa_list'            => (array) $product->get_meta( 'qa_list' ),
			// Issue #203 / #222: 空值 / '0' / 0 / 不存在 一律回 null，
			// 避免前端 DatePicker 把 0 解讀為 1970-01-01 或顯示 "Invalid date"。
			'course_schedule'    => $this->meta_int_or_null( $product, 'course_schedule' ),
			'course_hour'        => (int) $product->get_meta( 'course_hour' ),
			'course_minute'      => (int) $product->get_meta( 'course_minute' ),
			'teacher_ids'        => (array) \get_post_meta( $product->get_id(), 'teacher_ids', false ),
			'course_length'      => $course_length,
			'classroom_link'     => (string) CourseUtils::get_classroom_permalink( $product->get_id(), 'any' ),
			// 外部課程欄位（站內課程為空字串）
			'product_url'        => ( $product instanceof \WC_Product_External ) ? $product->get_product_url() : '',
			'button_text'        => ( $product instanceof \WC_Product_External ) ? $product->get_button_text() : '',
			// Issue #243：每門課程獨立的購買按鈕文字（方案 B）；空字串時前台 fallback 全站設定 → 預設「立即報名」
			'enroll_button_text' => (string) $product->get_meta( 'enroll_button_text' ),
		];

		return $base_array;
	}

	/**
	 * 取得 product meta 的 nullable int 值
	 *
	 * Issue #222：對 `''` / `'0'` / `0` / 不存在 的 meta 統一回傳 `null`，避免前端
	 * DatePicker 把 0 解讀為 1970-01-01 或顯示 "Invalid date"。只有合法的 timestamp
	 * （> 0 的 int / 純數字字串）才回傳 `(int)` 轉型後的值。
	 *
	 * @param \WC_Product $product  Product instance.
	 * @param string      $meta_key Meta key.
	 *
	 * @return int|null
	 */
	private function meta_int_or_null( \WC_Product $product, string $meta_key ): ?int {
		$raw = $product->get_meta( $meta_key );
		// 統一轉成 string 以便比對 falsy 值（含 array 等異常型別會自然降級）
		$as_string = is_scalar( $raw ) ? (string) $raw : '';
		if ( '' === $as_string || '0' === $as_string ) {
			return null;
		}
		$as_int = (int) $as_string;
		return $as_int > 0 ? $as_int : null;
	}

	/**
	 * Post courses callback
	 *
	 * @see https://rudrastyh.com/woocommerce/create-product-programmatically.html
	 *
	 * @param \WP_REST_Request $request Request.
	 *
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function post_courses_callback( $request ): \WP_REST_Response|\WP_Error {
		/** @var array<string, array<mixed>|string> $meta_data */
		[
			'product' => $product,
			'data'      => $data,
			'meta_data' => $meta_data,
			'original_type' => $original_type,
		] = $this->separator($request);

		$this->handle_save_course_data($product, $data );
		$result = $this->handle_save_course_meta_data($product, $meta_data, $original_type );

		if (true !== $result ) {
			return $result;
		}

		return new \WP_REST_Response(
			[
				'code'    => 'create_success',
				'message' => __( 'Added successfully', 'power-course' ),
				'data'    => [
					'id' => (string) $product->get_id(),
				],
			]
		);
	}

	/**
	 * 處理並分離產品資訊
	 *
	 * 根據請求分離產品資訊，並處理描述欄位。
	 *
	 * Issue #235：取出 confirm_type_change 與 type 兩個欄位，於上層 callback
	 * 透過 handle_type_change() 處理 WC_Product class 切換。external 未帶
	 * confirm_type_change 旗標時被忽略（向下相容）；站內子類型（simple / subscription）
	 * 只影響定價模式、不換 class，因此不需要旗標。
	 *
	 * @param \WP_REST_Request $request 包含產品資訊的請求對象。
	 * @throws \Exception 當找不到商品時拋出異常。.
	 * @return array{product:\WC_Product, data: array<string, mixed>, meta_data: array<string, mixed>, confirm_type_change: bool, target_type: ?string, original_type: string} 包含產品對象、資料、元數據、類型切換意圖與原始商品類型的陣列。
	 */
	private function separator( $request ): array {
		$id = $request['id'] ?? '';

		$body_params = $request->get_body_params();

		$skip_keys   = [
			'feature_video',
			'trial_video',
			'trial_videos',
			'description',
			'short_description',
			'slug',
		];
		$body_params = WP::sanitize_text_field_deep($body_params, true, $skip_keys);

		// 將 '[]' 轉為 []，例如，清除原本分類時，如果空的，前端會是 undefined，轉成 formData 時會遺失
		/** @var array<string, mixed|string> $body_params */
		$body_params = is_array($body_params) ? General::parse($body_params) : [];

		// 取出 is_external 參數，在決定產品實例類型後不需進入 meta_data 流程
		$is_external = ! empty( $body_params['is_external'] ) && 'false' !== $body_params['is_external'];
		unset( $body_params['is_external'] );

		// Issue #235：取出 confirm_type_change 與 type 旗標
		$confirm_type_change_raw = $body_params['confirm_type_change'] ?? false;
		$confirm_type_change     = ( true === $confirm_type_change_raw ) || ( 'true' === $confirm_type_change_raw ) || ( 1 === $confirm_type_change_raw ) || ( '1' === $confirm_type_change_raw );
		$target_type             = $confirm_type_change && isset( $body_params['type'] ) ? (string) $body_params['type'] : null;
		unset( $body_params['confirm_type_change'] );
		// 站內子類型（simple / subscription）不涉及 WC_Product class 切換，走既有 meta_data flow，
		// 不需 confirm_type_change；external 屬於 class 切換，未帶旗標時仍一律忽略（Issue #235 契約）。
		if ( ! $confirm_type_change
			&& isset( $body_params['type'] )
			&& ! in_array( (string) $body_params['type'], self::INLINE_PRODUCT_TYPES, true )
		) {
			unset( $body_params['type'] );
		}

		$product = \wc_get_product( $id );
		if ( ! $product ) {
			// 新增模式：根據 is_external 建立正確的產品實例
			if ( $is_external ) {
				$product = new \WC_Product_External();
			} else {
				$product = new \WC_Product_Simple();
			}
		}

		[
			'data'      => $data,
			'meta_data' => $meta_data,
		] = WP::separator( $body_params, 'product' );

		return [
			'product'             => $product,
			'data'                => $data,
			'meta_data'           => $meta_data,
			'confirm_type_change' => $confirm_type_change,
			'target_type'         => $target_type,
			// 必須在任何 $product->save() 之前取得：WC data store 會用 WC_Product class
			// 自報的類型覆寫 product_type taxonomy，訂閱外掛停用時 class fallback 成
			// WC_Product_Simple，save() 一跑既有的 subscription taxonomy 就被洗成 simple。
			'original_type'       => $this->get_product_type_slug( (int) $id ),
		];
	}

	/**
	 * 處理 WC_Product class 切換（Issue #235）
	 *
	 * 切換流程：
	 * 1. 驗證 target_type 為 simple 或 external，否則回 WP_Error(400)
	 * 2. 若 target_type 與當前 product type 相同，視為 no-op（不更動 taxonomy，回 skipped=true）
	 * 3. 否則：wp_set_object_terms() 切換 product_type taxonomy → wc_delete_product_transients() → 以新 class 重新實例化 product
	 *
	 * 切換後 product_url / button_text meta 不主動刪除，外部 ↔ 站內互轉時自動保留 / 帶回。
	 *
	 * @param \WC_Product $product     現有商品（會被 by-ref 替換為新 class 實例）
	 * @param string|null $target_type 目標類型 ('simple' | 'external')；null 代表未帶 confirm_type_change，跳過
	 * @param bool        $confirm     是否帶 confirm_type_change=true 旗標
	 * @return array{skipped: bool}|\WP_Error
	 */
	private function handle_type_change( \WC_Product &$product, ?string $target_type, bool $confirm ): array|\WP_Error {
		if ( ! $confirm ) {
			return [ 'skipped' => true ];
		}

		if ( null === $target_type || ! in_array( $target_type, [ 'simple', 'external' ], true ) ) {
			return new \WP_Error(
				'invalid_type_change',
				__( 'Switch target type only supports simple or external.', 'power-course' ),
				[ 'status' => 400 ]
			);
		}

		$product_id = $product->get_id();
		if ( ! $product_id ) {
			// 新增模式由 separator() 內依 is_external 決定 class，不在此處理切換
			return [ 'skipped' => true ];
		}

		// no-op：與當前類型一致
		if ( $product->get_type() === $target_type ) {
			return [ 'skipped' => true ];
		}

		// 切換 product_type taxonomy
		\wp_set_object_terms( $product_id, $target_type, 'product_type' );
		\wc_delete_product_transients( $product_id );
		\clean_post_cache( $product_id );

		// 以新 class 重新實例化 product，後續 handle_save_course_meta_data 等流程才會走對分支
		$product = ( 'external' === $target_type )
		? new \WC_Product_External( $product_id )
		: new \WC_Product_Simple( $product_id );

		return [ 'skipped' => false ];
	}

	/**
	 * 處理儲存課程資料
	 *
	 * Issue #203：
	 *   1. `date_on_sale_from` / `date_on_sale_to` 只要有一側為空就強制兩側同步清空，
	 *      對齊 antd RangePicker 介面語義（不支援單側清空）。
	 *   2. `date_on_sale_from` / `date_on_sale_to` 為空字串時 convert 為 `null`，
	 *      對齊 WC_Product::set_date_on_sale_from / _to 的合約。
	 *
	 * @param \WC_Product          $product 產品物件
	 * @param array<string, mixed> $data 要更新的資料
	 * @return void
	 */
	private function handle_save_course_data( \WC_Product $product, array $data ): void {
		// Issue #237: virtual 由 request payload 決定，不再強制覆寫。
		// 若 request 未送 'virtual' key，下方 foreach 不會呼叫 set_virtual()，
		// product `_virtual` meta 保持原值（向下相容既有合約 #203）。

		// 新建站內課程（尚無 ID、非外部課程）若未指定 virtual，預設為虛擬商品（線上課程無需物流）。
		// 僅補預設值、不覆寫使用者顯式送出的 virtual，故不影響編輯模式與 #237 合約。
		// 此兜底涵蓋所有建立路徑：Admin SPA、MCP course_create、REST。
		if (
			0 === $product->get_id()
			&& ! ( $product instanceof \WC_Product_External )
			&& ! array_key_exists( 'virtual', $data )
		) {
			$data['virtual'] = true;
		}

		// Issue #203: date_on_sale 單側清空時，強制兩側同步清空
		$has_from = array_key_exists( 'date_on_sale_from', $data );
		$has_to   = array_key_exists( 'date_on_sale_to', $data );
		if ( $has_from || $has_to ) {
			$from_value = $has_from ? (string) ( $data['date_on_sale_from'] ?? '' ) : null;
			$to_value   = $has_to ? (string) ( $data['date_on_sale_to'] ?? '' ) : null;
			$from_empty = $has_from && '' === $from_value;
			$to_empty   = $has_to && '' === $to_value;
			if ( $from_empty || $to_empty ) {
				$data['date_on_sale_from'] = '';
				$data['date_on_sale_to']   = '';
			}
		}

		// Issue #203: date_on_sale setter 對空字串的處理不一致，統一 convert '' → null
		foreach ( [ 'date_on_sale_from', 'date_on_sale_to' ] as $date_key ) {
			if ( array_key_exists( $date_key, $data ) && '' === $data[ $date_key ] ) {
				$data[ $date_key ] = null;
			}
		}

		// 這些欄位會經由 WC data store 傳入 wp_update_post（post_content / post_excerpt / post_title 等），
		// 其內部 wp_unslash 會咬掉跳脫字元；REST 傳入的是乾淨字串，需預先 wp_slash 抵銷。
		// （WC data store 只對 meta 欄位自行 wp_slash，post 欄位沒有，見 WC_Product_Data_Store_CPT::update()）
		$post_table_string_keys = [ 'name', 'slug', 'description', 'short_description', 'post_password' ];

		foreach ( $data as $key => $value ) {
			$method_name = 'set_' . $key;
			if ( \in_array( $key, $post_table_string_keys, true ) && \is_string( $value ) ) {
				$value = \wp_slash( $value );
			}
			$product->$method_name( $value );
		}

		$product->save();
	}

	/**
	 * 儲存課程的元資料
	 *
	 * @param \WC_Product                        $product 代表 WooCommerce 產品的物件
	 * @param array<string, array<mixed>|string> $meta_data 需要更新的元資料陣列
	 * @param string                             $original_type 進入本次請求時的 product_type taxonomy slug（由 separator() 在 save 之前取得）
	 * @return \WP_Error|true
	 */
	private function handle_save_course_meta_data( \WC_Product $product, array $meta_data, string $original_type = '' ): \WP_Error|bool {
		// 判斷是否為外部課程
		$is_external = $product instanceof \WC_Product_External;

		// type 會被儲存為商品的類型，不需要再額外存進 meta data。
		//
		// 未提供 type 時代表「不變更商品類型」（部分更新語意，與其他欄位「未送 key = 保持原狀」
		// 的合約一致）。MCP CourseUpdateTool 的 schema 沒有 type 欄位、一律走此路徑，
		// 若在此把缺漏的 type 當成 simple，任何一次部分更新都會把訂閱課程降級並清空訂閱 meta。
		$has_type_field = \array_key_exists( 'type', $meta_data );
		$type_raw       = $meta_data['type'] ?? '';
		$requested_type = \is_string( $type_raw ) ? $type_raw : '';
		unset( $meta_data['type'] );

		// 用 separator() 在 save 之前取得的原始 taxonomy 判斷，不用 $product->get_type()：
		// 訂閱外掛未啟用時 WC_Product_Subscription class 不存在，
		// wc_get_product() 會 fallback 成 WC_Product_Simple 並謊報 'simple'。
		$is_subscription = $has_type_field ? ( 'subscription' === $requested_type ) : ( 'subscription' === $original_type );

		if ( $is_external ) {
			// 外部課程處理：取出 product_url 與 button_text，套用並驗證
			$product_url_raw = $meta_data['product_url'] ?? '';
			$button_text_raw = $meta_data['button_text'] ?? '';
			$product_url     = is_string( $product_url_raw ) ? $product_url_raw : '';
			$button_text     = is_string( $button_text_raw ) ? $button_text_raw : '';
			unset( $meta_data['product_url'], $meta_data['button_text'] );

			// 驗證 product_url（只有在有傳入時才驗證）
			if ( '' !== $product_url ) {
				$validation = $this->validate_product_url( $product_url );
				if ( \is_wp_error( $validation ) ) {
					return $validation;
				}
				$product->set_product_url( $product_url );
			} elseif ( 0 === $product->get_id() ) {
				// 新增模式下 product_url 為必填
				return new \WP_Error(
					'product_url_required',
					__( 'product_url is required for external courses', 'power-course' ),
					[ 'status' => 400 ]
				);
			}

			// 設定 button_text（Issue #235「外部 ↔ 站內互轉時自動保留 / 帶回」語意，
			// 見 handle_type_change() 的 docblock）：
			// 1. 請求有帶值             → 直接套用
			// 2. 沒帶值但商品已有既有值  → 維持原值（切回 external 時由 _button_text meta 帶回）
			// 3. 兩者皆空（新增外部課程）→ 才落到預設值
			// 第 2 種情況若也寫入預設值，站長自訂的 CTA 文字會在任何一次未帶 button_text 的
			// 部分更新中被靜默覆寫；且與上方 product_url 的處理方式不一致（那邊有 '' !== 守衛）。
			if ( '' !== $button_text ) {
				$product->set_button_text( $button_text );
			} elseif ( '' === (string) $product->get_button_text() ) {
				$product->set_button_text( __( 'Visit course', 'power-course' ) );
			}

			// product_url 與 button_text 是 WC_Product_External 的 extra_data props，
			// 必須透過 $product->save() 才能持久化，save_meta_data() 不會處理這些欄位
			$product->save();

			// 外部課程不適用：subscription、limit、course_schedule
			SubscriptionUtils::delete_meta( $product );
			foreach ( SubscriptionUtils::get_fields() as $field ) {
				unset( $meta_data[ $field ] );
			}
			$external_unsupported_keys = [ 'limit_type', 'limit_value', 'limit_unit', 'course_schedule' ];
			foreach ( $external_unsupported_keys as $key ) {
				unset( $meta_data[ $key ] );
			}
		} else {
			// 站內課程：訂閱處理邏輯
			// 只有在請求「顯式指定 type=subscription」時才驗證訂閱外掛，
			// 否則訂閱外掛一旦停用，連「只改課程名稱」這種更新都會被擋成 400。
			if ( $has_type_field && $is_subscription ) {
				$validation = SubscriptionUtils::validate_class();
				if ( \is_wp_error( $validation ) ) {
					return $validation;
				}
			}

			// 顯式切換為非訂閱商品時，才刪除訂閱商品的相關資料。
			// 未提供 type 的部分更新不得清掉既有訂閱設定。
			if ( $has_type_field && ! $is_subscription ) {
				SubscriptionUtils::delete_meta( $product );
				foreach ( SubscriptionUtils::get_fields() as $field ) {
					unset( $meta_data[ $field ] );
				}
			}
		}

		unset( $meta_data['images'] ); // 圖片只做顯示用，不用存
		$meta_data = SalesCount::sanitize_meta( $meta_data ); // 額外銷量正規化為非負整數（Issue #269）

		// Issue #334：不接受從 REST 寫入 `_elementor_*` meta。表單 hidden 欄位殘留的空值會把
		// `_elementor_edit_mode` 清成空字串，前台就不套 Elementor 版面；Elementor 的狀態交給 Elementor 管理。
		$meta_data = ElementorMeta::strip( $meta_data );

		// Issue #10: 處理 trial_videos（多影片試看）—— 驗證、過濾、JSON 編碼後寫入，並清除舊的單一 trial_video meta
		if ( array_key_exists( 'trial_videos', $meta_data ) ) {
			$trial_videos_result = $this->handle_trial_videos_meta( $product, $meta_data['trial_videos'] );
			unset( $meta_data['trial_videos'] );
			if ( $trial_videos_result instanceof \WP_Error ) {
				return $trial_videos_result;
			}
		}

		// 將 teacher_ids 分離出來，因為要單獨處理，不是直接存 serialized array 進 db（一個值一筆 meta）
		//
		// Issue #319：部分更新語意——請求「沒帶這個 key」代表不變更，必須保留既有 meta。
		// 舊寫法把缺漏的 key 預設成 []，導致課程列表的顯示 / 隱藏按鈕（只送 catalog_visibility）
		// 每按一次就把講師全部清掉。要清空請明確送空陣列：multipart 會丟掉空陣列，所以送字串 '[]'
		// （separator() 經 General::parse 轉成 []）；直接呼叫本方法時送 [] 即可。
		$array_keys = [ 'teacher_ids' ];
		foreach ( $array_keys as $meta_key ) {
			if ( ! \array_key_exists( $meta_key, $meta_data ) ) {
				continue;
			}

			$array_value = $meta_data[ $meta_key ];
			unset( $meta_data[ $meta_key ] );

			// 非陣列值（例如純字串、空字串）維持舊行為：不變更既有 meta
			if ( ! \is_array( $array_value ) ) {
				continue;
			}

			// 先刪除現有的值，再逐筆寫入新清單
			$product->delete_meta_data( $meta_key );

			/** @var array<string, array<mixed>|string> $array_value */
			foreach ( $array_value as $meta_value ) {
				$product->add_meta_data( $meta_key, $meta_value );
			}
		}

		\do_action( LifeCycle::BEFORE_UPDATE_PRODUCT_META_ACTION, $product, $meta_data );

		// 最後再來處理剩餘的 meta_data
		// 注意：WC 自訂 meta 路徑不需要 wp_slash——add_meta() 內部自行 wp_slash 抵銷 add_metadata 的 unslash，
		// update_meta() 走 update_metadata_by_mid（無 unslash），值原樣落地（有整合測試守著 round-trip）
		foreach ( $meta_data as $key => $value ) {
			$product->update_meta_data( $key, $value );
		}

		$product->update_meta_data( '_' . AdminProduct::PRODUCT_OPTION_NAME, 'yes' );

		$product->save_meta_data();

		$id = $product->get_id();

		// 根據產品類型設定正確的 product_type taxonomy
		if ( $is_external ) {
			$product_type_term = 'external';
		} elseif ( $is_subscription ) {
			$product_type_term = 'subscription';
		} else {
			$product_type_term = 'simple';
		}

		// 已經是目標類型就不重寫 taxonomy——未提供 type 的部分更新在此形成 no-op，
		// 不會把 subscription 之外的既有類型洗掉。
		if ( $product_type_term !== $this->get_product_type_slug( $id ) ) {
			$result = \wp_set_object_terms( $id, $product_type_term, 'product_type' );

			if ( \is_wp_error( $result ) ) {
				return $result;
			}
		}

		\wc_delete_product_transients( $id );

		return true;
	}

	/**
	 * 讀取商品目前的 product_type taxonomy term slug
	 *
	 * 刻意不使用 \WC_Product::get_type()：該方法回傳的是 PHP class 自報的類型，
	 * 對應外掛（如 WooCommerce Subscriptions）停用時 class 不存在，
	 * wc_get_product() 會 fallback 成 WC_Product_Simple 而回報 'simple'，
	 * 據此寫回 taxonomy 會把既有訂閱商品永久降級。
	 *
	 * @param int $product_id 商品 ID
	 * @return string term slug；查無資料時回傳空字串
	 */
	private function get_product_type_slug( int $product_id ): string {
		if ( ! $product_id ) {
			return '';
		}

		$terms = \wp_get_object_terms( $product_id, 'product_type', [ 'fields' => 'slugs' ] );
		if ( \is_wp_error( $terms ) || ! $terms ) {
			return '';
		}

		return (string) $terms[0];
	}

	/**
	 * 驗證外部課程的 product_url
	 *
	 * 驗證規則：
	 * 1. 不可為空
	 * 2. 必須以 http:// 或 https:// 開頭
	 * 3. 必須通過 filter_var FILTER_VALIDATE_URL 驗證
	 * 4. 排除 javascript: 等非法協定
	 *
	 * @param string $url 要驗證的 URL
	 * @return \WP_Error|true
	 */
	private function validate_product_url( string $url ): \WP_Error|bool {
		if ( '' === $url ) {
			return new \WP_Error(
				'product_url_required',
				__( 'product_url is required for external courses', 'power-course' ),
				[ 'status' => 400 ]
			);
		}

		// 必須以 http:// 或 https:// 開頭
		if ( ! \str_starts_with( $url, 'http://' ) && ! \str_starts_with( $url, 'https://' ) ) {
			return new \WP_Error(
				'product_url_invalid',
				__( 'product_url must start with http:// or https://', 'power-course' ),
				[ 'status' => 400 ]
			);
		}

		// 使用 filter_var 驗證 URL 格式
		if ( false === \filter_var( $url, \FILTER_VALIDATE_URL ) ) {
			return new \WP_Error(
				'product_url_invalid',
				__( 'product_url format is invalid, please provide a complete URL', 'power-course' ),
				[ 'status' => 400 ]
			);
		}

		return true;
	}

	/**
	 * 讀取 trial_videos 並做 lazy migration（Issue #10）
	 *
	 * 讀取順序：
	 * 1. 優先讀新的 trial_videos postmeta（JSON 字串或陣列）
	 * 2. 回退讀舊的 trial_video（單一 VideoObject）；type === 'none' 視為空
	 * 3. 都沒有則回空陣列
	 *
	 * @param \WC_Product $product 商品物件
	 * @return array<int, array<string, mixed>>
	 */
	private function get_normalized_trial_videos( \WC_Product $product ): array {
		$raw = $product->get_meta( 'trial_videos' );

		// 新欄位：可能是 JSON 字串（透過 wp_json_encode 寫入）或已被 WP 反序列化為陣列
		if ( is_string( $raw ) && '' !== $raw ) {
			$decoded = json_decode( $raw, true );
			if ( is_array( $decoded ) ) {
				return array_values( array_filter( $decoded, 'is_array' ) );
			}
		}
		if ( is_array( $raw ) ) {
			return array_values( array_filter( $raw, 'is_array' ) );
		}

		// Lazy migration：若無 trial_videos 但有舊的 trial_video，包裝成陣列
		$legacy = $product->get_meta( 'trial_video' );
		if ( is_array( $legacy ) && isset( $legacy['type'] ) && 'none' !== $legacy['type'] ) {
			return [ $legacy ];
		}

		return [];
	}

	/**
	 * 取得 deprecated 的單一 trial_video 欄位（向下相容）
	 *
	 * @param \WC_Product $product 商品物件
	 * @return array<string, mixed>
	 */
	private function get_legacy_trial_video( \WC_Product $product ): array {
		$videos = $this->get_normalized_trial_videos( $product );
		if ( ! empty( $videos[0] ) && is_array( $videos[0] ) ) {
			return $videos[0];
		}
		$legacy = $product->get_meta( 'trial_video' );
		if ( is_array( $legacy ) && ! empty( $legacy ) ) {
			return $legacy;
		}
		return [
			'type' => 'none',
			'id'   => '',
			'meta' => [],
		];
	}

	/**
	 * 處理 trial_videos meta 的驗證與儲存（Issue #10）
	 *
	 * 驗證規則：
	 * 1. 必須為陣列
	 * 2. 原始長度不可超過 6
	 * 3. 每筆必須是物件（associative array）且含 'type' 字段
	 * 4. type === 'none' 的項目自動過濾，不寫入
	 *
	 * 儲存：以 wp_json_encode 寫入 trial_videos postmeta，並刪除舊的單一 trial_video meta。
	 *
	 * @param \WC_Product $product 商品物件
	 * @param mixed       $value   待驗證的 trial_videos 原始值
	 * @return \WP_Error|true
	 */
	private function handle_trial_videos_meta( \WC_Product $product, $value ): \WP_Error|bool {
		if ( ! is_array( $value ) ) {
			return new \WP_Error(
				'trial_videos_invalid',
				__( 'trial_videos must be an array', 'power-course' ),
				[ 'status' => 400 ]
			);
		}

		// 數字索引判斷：避免單一 VideoObject（associative array）被誤判為長度 1 的陣列
		// 不使用 array_is_list（PHP 8.1+），改以 array_keys 比對
		if ( ! empty( $value ) && array_keys( $value ) !== range( 0, count( $value ) - 1 ) ) {
			return new \WP_Error(
				'trial_videos_invalid',
				__( 'trial_videos must be an array', 'power-course' ),
				[ 'status' => 400 ]
			);
		}

		if ( count( $value ) > 6 ) {
			return new \WP_Error(
				'trial_videos_too_many',
				sprintf(
					/* translators: %d: 試看影片數量上限 */
					__( 'At most %d trial videos can be added', 'power-course' ),
					6
				),
				[ 'status' => 400 ]
			);
		}

		$filtered = [];
		foreach ( $value as $video ) {
			if ( ! is_array( $video ) ) {
				return new \WP_Error(
					'trial_videos_invalid_item',
					__( 'Each trial video must be an object', 'power-course' ),
					[ 'status' => 400 ]
				);
			}
			if ( ! array_key_exists( 'type', $video ) ) {
				return new \WP_Error(
					'trial_videos_invalid_item',
					__( 'Each trial video must contain "type" field', 'power-course' ),
					[ 'status' => 400 ]
				);
			}
			if ( 'none' === ( $video['type'] ?? '' ) ) {
				continue;
			}
			$filtered[] = $video;
		}

		// 以 JSON 字串儲存，避免 WordPress PHP serialize 在 DB inspector 中可讀性差
		// 不需 wp_slash：WC 自訂 meta 路徑（add_meta / update_metadata_by_mid）值原樣落地
		$product->update_meta_data( 'trial_videos', (string) wp_json_encode( $filtered ) );

		// Lazy migration：寫入新欄位後同步刪除舊的單一 trial_video meta
		$product->delete_meta_data( 'trial_video' );

		return true;
	}

	/**
	 * Post courses with id callback
	 * 更新課程
	 *
	 * @param \WP_REST_Request<array{'id': string}> $request Request.
	 *
	 * @return \WP_REST_Response|\WP_Error
	 */
	public function post_courses_with_id_callback( \WP_REST_Request $request ):\WP_REST_Response|\WP_Error { // phpcs:ignore
		\nocache_headers();

		/** @var array<string, array<mixed>|string> $meta_data */
		[
			'product'             => $product,
			'data'                => $data,
			'meta_data'           => $meta_data,
			'confirm_type_change' => $confirm_type_change,
			'target_type'         => $target_type,
			'original_type'       => $original_type,
		] = $this->separator($request);

		// Issue #235：在 handle_save_* 之前先處理類型切換，後續流程才會走對分支
		$type_change_result = $this->handle_type_change( $product, $target_type, $confirm_type_change );
		if ( $type_change_result instanceof \WP_Error ) {
			return $type_change_result;
		}

		// class 切換成功時 taxonomy 已被改寫，原始類型不再是後續判斷依據
		if ( false === $type_change_result['skipped'] ) {
			$original_type = (string) $target_type;
		}

		$this->handle_save_course_data($product, $data );
		$result = $this->handle_save_course_meta_data($product, $meta_data, $original_type );

		if (true !== $result ) {
			return $result;
		}

		return new \WP_REST_Response(
			[
				'code'                => 'update_success',
				'message'             => __( 'Updated successfully', 'power-course' ),
				'data'                => [
					'id' => $product->get_id(),
				],
				'type_change_skipped' => (bool) ( $type_change_result['skipped'] ?? false ),
			]
		);
	}



	/**
	 * 刪除課程
	 *
	 * @param \WP_REST_Request $request Request.
	 *
	 * @return \WP_REST_Response
	 * @throws \Exception 當刪除課程資料失敗時拋出異常
	 */
	public function delete_courses_callback( $request ) {
		$body_params = $request->get_json_params();

		$body_params = WP::sanitize_text_field_deep( $body_params, false );

		// @phpstan-ignore-next-line
		$ids = @$body_params['ids'];
		$ids = is_array( $ids ) ? $ids : [];

		foreach ($ids as $id) {
			/** @var string $id */
			$result = \wp_delete_post( (int) $id, true );
			if (!$result) {
				throw new \Exception(__('Failed to delete course data', 'power-course') . " #{$id}");
			}
		}

		return new \WP_REST_Response(
			[
				'code'    => 'delete_success',
				'message' => __( 'Deleted successfully', 'power-course' ),
				'data'    => $ids,
			]
		);
	}


	/**
	 * Delete courses with id callback
	 *
	 * @param \WP_REST_Request $request Request.
	 *
	 * @return \WP_REST_Response
	 */
	public function delete_courses_with_id_callback( $request ) {
		$id = (int) $request['id'];
		if ( empty( $id ) ) {
			return new \WP_REST_Response(
				[
					'code'    => 'id_not_provided',
					'message' => __( 'Failed to delete, please provide ID', 'power-course' ),
					'data'    => null,
				],
				400
			);
		}

		\wp_delete_post( $id, true );

		return new \WP_REST_Response(
			[
				'code'    => 'delete_success',
				'message' => __( 'Deleted successfully', 'power-course' ),
				'data'    => [
					'id' => $id,
				],
			]
		);
	}

	/**
	 * Get terms callback
	 *
	 * @see https://developer.wordpress.org/reference/functions/get_terms/
	 *
	 * @param \WP_REST_Request $request Request.
	 *
	 * @return array
	 * @phpstan-ignore-next-line
	 */
	public function get_courses_terms_callback( $request ) { // phpcs:ignore

		$params = $request->get_query_params();

		$params = WP::sanitize_text_field_deep( $params, false );

		$formatted_terms = is_array($params) ? Product::format_terms( $params ) : [];

		return $formatted_terms;
	}

	/**
	 * Get options callback
	 *
	 * @param \WP_REST_Request $request Request.
	 *
	 * @return array
	 * @phpstan-ignore-next-line
	 */
	public function get_courses_options_callback( $request ) { // phpcs:ignore
		$formatted_cats = Product::format_terms();
		$formatted_tags = Product::format_terms(
			[
				'taxonomy' => 'product_tag',
			]
			);

		$top_sales_products = CourseUtils::get_top_sales_courses( 5 );

		[
			'max_price' => $max_price,
			'min_price' => $min_price,
		] = Product::get_max_min_prices();

		return [
			'product_cats'       => $formatted_cats,
			'product_tags'       => $formatted_tags,
			'top_sales_products' => $top_sales_products,
			'max_price'          => (int) $max_price,
			'min_price'          => (int) $min_price,
		];
	}
}
