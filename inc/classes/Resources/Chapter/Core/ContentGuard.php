<?php

declare( strict_types=1 );

namespace J7\PowerCourse\Resources\Chapter\Core;

/**
 * 章節內容存取防護
 *
 * 章節（pc_chapter）註冊為 public CPT，是為了讓上課頁的永久連結（/classroom/...）可以運作；
 * 但觀看權限只在上課頁模板（single-pc_chapter.php）檢查。WordPress 其他原生輸出管道
 * （REST、feed、站內搜尋、oEmbed、sitemap、留言 feed、媒體 REST…）不會經過那個模板，
 * 所以必須在這裡逐一收斂，讓它們與上課頁的權限一致：
 *
 * 1. `wp/v2/pc_chapter` 系列 REST 路由：只有能編輯章節的人可以使用（後台、Gutenberg、Elementor）。
 * 2. `wp/v2/search`：無編輯權限者搜不到章節。
 * 3. 前台列表型查詢（搜尋、feed、首頁 / 作者 / 日期列表）：一律不含章節。
 *    單一章節頁（singular）不處理，交給上課頁模板判斷觀看權限。
 * 4. oEmbed 與 /embed/ 頁：章節不提供嵌入。
 * 5. 站台地圖：不列出章節。
 * 6. 掛在章節上的留言（Issue #234 之前的舊資料）：不出現在留言 feed、最新留言區塊 / 小工具、`wp/v2/comments`。
 * 7. 掛在章節上的附件：無編輯權限者無法經 `wp/v2/media` 列出。
 *
 * 章節設為 exclude_from_search 後，WordPress 的 404 猜測轉址會略過章節，
 * 這裡另外補回章節的猜測轉址（舊版「課程 slug / 章節 slug」網址仍可導到章節）。
 *
 * 上課頁、章節永久連結、已購學員、權限到期、課程通行證的判斷都不在這裡，維持原樣。
 */
final class ContentGuard {
	use \J7\WpUtils\Traits\SingletonTrait;

	/** Constructor */
	public function __construct() {
		// REST
		\add_filter( 'rest_request_before_callbacks', [ __CLASS__, 'guard_rest_request' ], 10, 3 );
		\add_filter( 'rest_post_search_query', [ __CLASS__, 'exclude_from_rest_search' ], 10, 2 );
		\add_filter( 'rest_comment_query', [ __CLASS__, 'exclude_comments_from_rest' ], 10, 2 );
		\add_filter( 'rest_attachment_query', [ __CLASS__, 'exclude_attachments_from_rest' ], 10, 2 );

		// 前台查詢（搜尋、feed、列表）
		\add_action( 'pre_get_posts', [ __CLASS__, 'exclude_from_listing_queries' ], 10, 1 );
		\add_filter( 'comment_feed_where', [ __CLASS__, 'exclude_from_comment_feed' ], 10, 2 );
		\add_filter( 'widget_comments_args', [ __CLASS__, 'exclude_from_recent_comments' ], 10, 1 );

		// oEmbed / embed
		\add_filter( 'oembed_request_post_id', [ __CLASS__, 'disable_oembed' ], 10, 1 );
		\add_action( 'template_redirect', [ __CLASS__, 'disable_embed_template' ], 0 );

		// sitemap
		\add_filter( 'wp_sitemaps_post_types', [ __CLASS__, 'exclude_from_sitemap' ], 10, 1 );

		// 404 猜測轉址
		\add_filter( 'pre_redirect_guess_404_permalink', [ __CLASS__, 'guess_chapter_permalink' ], 10, 1 );
	}

	/**
	 * 目前使用者是否能透過 REST 讀取章節
	 *
	 * 以章節 CPT 的 edit_posts 能力判斷（capability_type = post，即 edit_posts）。
	 *
	 * @param \WP_REST_Request<array<string, mixed>>|null $request 請求，供 filter 判斷.
	 * @return bool
	 */
	public static function can_read_via_rest( ?\WP_REST_Request $request = null ): bool {
		$post_type_object = \get_post_type_object( CPT::POST_TYPE );
		$capability       = $post_type_object instanceof \WP_Post_Type ? (string) $post_type_object->cap->edit_posts : 'edit_posts';
		$can              = \current_user_can( $capability );

		/**
		 * 是否允許目前使用者透過 WordPress REST（wp/v2）讀取章節、章節留言與章節附件
		 *
		 * 預設只有能編輯章節的使用者可以。
		 *
		 * @param bool                  $can     是否允許.
		 * @param \WP_REST_Request|null $request 目前的 REST 請求.
		 */
		return (bool) \apply_filters( 'power_course_can_read_chapter_via_rest', $can, $request );
	}

	/**
	 * 擋下無編輯權限者對章節 REST 路由的請求
	 *
	 * 用 rest_request_before_callbacks 而非 rest_pre_dispatch，
	 * 因為 _embed 與 batch 請求都會經過這裡。
	 *
	 * @param mixed $response 目前的回應（通常為 null）.
	 * @param mixed $handler  路由 handler.
	 * @param mixed $request  請求.
	 * @return mixed
	 */
	public static function guard_rest_request( $response, $handler, $request ) {
		if ( ! $request instanceof \WP_REST_Request ) {
			return $response;
		}

		$route = \untrailingslashit( $request->get_route() );
		if ( ! self::is_protected_rest_route( $route ) ) {
			return $response;
		}

		if ( self::can_read_via_rest( $request ) ) {
			return $response;
		}

		return new \WP_Error(
			'rest_forbidden',
			\esc_html__( 'Sorry, you are not allowed to do that.', 'power-course' ),
			[ 'status' => \rest_authorization_required_code() ]
		);
	}

	/**
	 * 是否為需要保護的 REST 路由
	 *
	 * - wp/v2/pc_chapter 與其子路由（revisions / autosaves）
	 * - 單一留言 / 單一附件，且所屬 post 為章節
	 *
	 * @param string $route 路由.
	 * @return bool
	 */
	private static function is_protected_rest_route( string $route ): bool {
		$post_type_object = \get_post_type_object( CPT::POST_TYPE );
		if ( ! $post_type_object instanceof \WP_Post_Type ) {
			return false;
		}

		$namespace = \is_string( $post_type_object->rest_namespace ) && '' !== $post_type_object->rest_namespace ? $post_type_object->rest_namespace : 'wp/v2';
		$base      = \is_string( $post_type_object->rest_base ) && '' !== $post_type_object->rest_base ? $post_type_object->rest_base : CPT::POST_TYPE;
		$prefix    = '/' . \trim( $namespace, '/' ) . '/' . \trim( $base, '/' );

		if ( $route === $prefix || \str_starts_with( $route, $prefix . '/' ) ) {
			return true;
		}

		// 單一留言：/wp/v2/comments/{id}
		if ( \preg_match( '#^/wp/v2/comments/(\d+)$#', $route, $matches ) ) {
			$comment = \get_comment( (int) $matches[1] );
			return $comment instanceof \WP_Comment && CPT::POST_TYPE === \get_post_type( (int) $comment->comment_post_ID );
		}

		// 單一附件：/wp/v2/media/{id}
		if ( \preg_match( '#^/wp/v2/media/(\d+)$#', $route, $matches ) ) {
			$attachment = \get_post( (int) $matches[1] );
			if ( ! $attachment instanceof \WP_Post || $attachment->post_parent <= 0 ) {
				return false;
			}
			return CPT::POST_TYPE === \get_post_type( $attachment->post_parent );
		}

		return false;
	}

	/**
	 * REST wp/v2/search：無編輯權限者搜不到章節
	 *
	 * @param mixed $query_args WP_Query 參數.
	 * @param mixed $request    請求.
	 * @return mixed
	 */
	public static function exclude_from_rest_search( $query_args, $request ) {
		if ( ! \is_array( $query_args ) || self::can_read_via_rest( $request instanceof \WP_REST_Request ? $request : null ) ) {
			return $query_args;
		}

		$post_types = \array_map( 'strval', \array_filter( (array) ( $query_args['post_type'] ?? [] ), 'is_scalar' ) );
		if ( ! \in_array( CPT::POST_TYPE, $post_types, true ) ) {
			return $query_args;
		}

		$post_types = \array_values( \array_diff( $post_types, [ CPT::POST_TYPE ] ) );
		if ( [] === $post_types ) {
			// 只搜章節：回傳空結果（post_type 空陣列會被 WP_Query 當成 post，所以要另外擋）
			$query_args['post_type'] = 'post';
			$query_args['post__in']  = [ 0 ];
			return $query_args;
		}

		$query_args['post_type'] = $post_types;
		return $query_args;
	}

	/**
	 * REST wp/v2/comments：無編輯權限者看不到掛在章節上的留言
	 *
	 * @param mixed $prepared_args WP_Comment_Query 參數.
	 * @param mixed $request       請求.
	 * @return mixed
	 */
	public static function exclude_comments_from_rest( $prepared_args, $request ) {
		if ( ! \is_array( $prepared_args ) || self::can_read_via_rest( $request instanceof \WP_REST_Request ? $request : null ) ) {
			return $prepared_args;
		}

		return self::add_comment_post_type_exclusion( $prepared_args );
	}

	/**
	 * REST wp/v2/media：無編輯權限者無法列出掛在章節上的附件
	 *
	 * @param mixed $args    WP_Query 參數.
	 * @param mixed $request 請求.
	 * @return mixed
	 */
	public static function exclude_attachments_from_rest( $args, $request ) {
		if ( ! \is_array( $args ) || self::can_read_via_rest( $request instanceof \WP_REST_Request ? $request : null ) ) {
			return $args;
		}

		$chapter_ids = self::get_all_chapter_ids();
		if ( [] === $chapter_ids ) {
			return $args;
		}

		// ?parent= 會轉成 post_parent__in，而 WP_Query 有 post_parent__in 時會忽略 post_parent__not_in，所以要先從 in 裡剔除
		if ( ! empty( $args['post_parent__in'] ) ) {
			$parent_in = \array_values( \array_diff( self::to_int_list( $args['post_parent__in'] ), $chapter_ids ) );
			if ( [] === $parent_in ) {
				$args['post__in'] = [ 0 ];
			}
			$args['post_parent__in'] = $parent_in;
		}

		$existing                    = self::to_int_list( $args['post_parent__not_in'] ?? [] );
		$args['post_parent__not_in'] = \array_values( \array_unique( \array_merge( $existing, $chapter_ids ) ) );

		return $args;
	}

	/**
	 * 前台列表型查詢（搜尋、feed、首頁 / 作者 / 日期列表）不含章節
	 *
	 * 單一章節頁（singular）不處理，交給上課頁模板判斷觀看權限。
	 * REST 請求不處理（由上面的 REST filter 負責），後台不處理（後台列表要能看到章節）。
	 *
	 * @param mixed $query 查詢.
	 * @return void
	 */
	public static function exclude_from_listing_queries( $query ): void {
		if ( ! $query instanceof \WP_Query ) {
			return;
		}

		if ( self::is_rest_request() ) {
			return;
		}

		if ( \is_admin() && ! \wp_doing_ajax() ) {
			return;
		}

		if ( $query->is_singular() ) {
			return;
		}

		// 前台主查詢一律處理；其他查詢（含 admin-ajax 的即時搜尋）只處理搜尋與 feed
		$should_guard = ( $query->is_main_query() && ! \wp_doing_ajax() ) || $query->is_search() || $query->is_feed();
		if ( ! $should_guard ) {
			return;
		}

		$post_type = $query->get( 'post_type' );

		if ( CPT::POST_TYPE === $post_type ) {
			self::force_empty_result( $query );
			return;
		}

		if ( \is_array( $post_type ) && \in_array( CPT::POST_TYPE, $post_type, true ) ) {
			$post_type = \array_values( \array_diff( \array_map( 'strval', \array_filter( $post_type, 'is_scalar' ) ), [ CPT::POST_TYPE ] ) );
			if ( [] === $post_type ) {
				self::force_empty_result( $query );
				return;
			}
			$query->set( 'post_type', $post_type );
		}

		// post_type 為空或 'any' 時，WP_Query 依 exclude_from_search 展開，CPT 已設 exclude_from_search = true
	}

	/**
	 * 讓查詢回傳空結果
	 *
	 * @param \WP_Query $query 查詢.
	 * @return void
	 */
	private static function force_empty_result( \WP_Query $query ): void {
		$query->set( 'post_type', 'post' );
		$query->set( 'post__in', [ 0 ] );
	}

	/**
	 * 留言 feed 不含掛在章節上的留言
	 *
	 * @param mixed $cwhere WHERE 子句.
	 * @param mixed $query  查詢.
	 * @return mixed
	 */
	public static function exclude_from_comment_feed( $cwhere, $query ) {
		if ( ! \is_string( $cwhere ) || ! $query instanceof \WP_Query ) {
			return $cwhere;
		}

		global $wpdb;

		if ( $query->is_singular() ) {
			// 單一文章的留言 feed：WP 只用 comment_post_ID 過濾、不 join posts
			$post = $query->posts[0] ?? null;
			if ( $post instanceof \WP_Post && CPT::POST_TYPE === $post->post_type ) {
				return $cwhere . ' AND 1=0';
			}
			return $cwhere;
		}

		// 全站留言 feed：WP 已 join posts 表
		return $cwhere . $wpdb->prepare( " AND {$wpdb->posts}.post_type <> %s", CPT::POST_TYPE ); // phpcs:ignore WordPress.DB.PreparedSQL.InterpolatedNotPrepared
	}

	/**
	 * 最新留言小工具 / 區塊不含掛在章節上的留言
	 *
	 * @param mixed $args get_comments 參數.
	 * @return mixed
	 */
	public static function exclude_from_recent_comments( $args ) {
		if ( ! \is_array( $args ) ) {
			return $args;
		}

		return self::add_comment_post_type_exclusion( $args );
	}

	/**
	 * 章節不提供 oEmbed
	 *
	 * @param mixed $post_id 對應的 post ID.
	 * @return mixed
	 */
	public static function disable_oembed( $post_id ) {
		if ( \is_numeric( $post_id ) && CPT::POST_TYPE === \get_post_type( (int) $post_id ) ) {
			return 0;
		}
		return $post_id;
	}

	/**
	 * 章節的 /embed/ 頁回 404（embed 模板不會經過上課頁模板的權限檢查）
	 *
	 * @return void
	 */
	public static function disable_embed_template(): void {
		if ( ! \is_embed() ) {
			return;
		}

		$post = \get_queried_object();
		if ( ! $post instanceof \WP_Post || CPT::POST_TYPE !== $post->post_type ) {
			return;
		}

		global $wp_query, $post;
		$wp_query->set_404();
		// set_404() 不會重設 is_embed，也不會清掉已查到的文章；
		// 不清空的話 embed 模板仍會在 404 回應中輸出章節標題與摘要
		$wp_query->posts        = [];
		$wp_query->post         = null;
		$wp_query->post_count   = 0;
		$wp_query->current_post = -1;
		$post                   = null; // phpcs:ignore WordPress.WP.GlobalVariablesOverride.Prohibited
		\status_header( 404 );
		\nocache_headers();
	}

	/**
	 * 章節網址 404 時，依 WordPress 預設方式猜測轉址到章節
	 *
	 * 核心的 redirect_guess_404_permalink() 只考慮 exclude_from_search = false 的文章類型，
	 * 章節設為 exclude_from_search 後，舊版的「課程 slug / 章節 slug」或打錯的章節網址會直接 404。
	 * 這裡只對章節補回同樣的猜測：只找已發佈章節，比對方式與核心相同（預設前綴比對，
	 * strict_redirect_guess_404_permalink 為 true 時完全比對）。轉址後仍由上課頁判斷觀看權限。
	 *
	 * @param mixed $pre 其他 filter 的結果，非 null 時不處理.
	 * @return mixed
	 */
	public static function guess_chapter_permalink( $pre ) {
		if ( null !== $pre || \get_query_var( 'feed' ) ) {
			return $pre;
		}

		if ( CPT::POST_TYPE !== \get_query_var( 'post_type' ) ) {
			return $pre;
		}

		$name = \get_query_var( 'name' );
		if ( ! \is_string( $name ) || '' === $name ) {
			$name = \get_query_var( CPT::POST_TYPE );
		}
		$name = \is_string( $name ) ? \sanitize_title( \basename( $name ) ) : '';
		if ( '' === $name ) {
			return $pre;
		}

		global $wpdb;
		$strict = (bool) \apply_filters( 'strict_redirect_guess_404_permalink', false );
		$like   = $wpdb->esc_like( $name ) . ( $strict ? '' : '%' );

		// phpcs:ignore WordPress.DB.DirectDatabaseQuery.DirectQuery, WordPress.DB.DirectDatabaseQuery.NoCaching
		$post_id = (int) $wpdb->get_var(
			$wpdb->prepare(
				"SELECT ID FROM {$wpdb->posts} WHERE post_type = %s AND post_status = 'publish' AND post_name LIKE %s ORDER BY post_name = %s DESC, ID ASC LIMIT 1",
				CPT::POST_TYPE,
				$like,
				$name
			)
		);

		if ( $post_id <= 0 ) {
			return $pre;
		}

		$permalink = \get_permalink( $post_id );
		return \is_string( $permalink ) ? $permalink : $pre;
	}

	/**
	 * 站台地圖不列出章節
	 *
	 * @param mixed $post_types 文章類型.
	 * @return mixed
	 */
	public static function exclude_from_sitemap( $post_types ) {
		if ( \is_array( $post_types ) ) {
			unset( $post_types[ CPT::POST_TYPE ] );
		}
		return $post_types;
	}

	/**
	 * 在 get_comments 參數加上「排除章節上的留言」條件
	 *
	 * WP_Comment_Query 沒有 post_type__not_in，改用 post__not_in 排除所有章節 ID。
	 *
	 * @param array<mixed> $args get_comments 參數.
	 * @return array<mixed>
	 */
	private static function add_comment_post_type_exclusion( array $args ): array {
		$chapter_ids = self::get_all_chapter_ids();
		if ( [] === $chapter_ids ) {
			return $args;
		}

		$existing             = self::to_int_list( $args['post__not_in'] ?? [] );
		$args['post__not_in'] = \array_values( \array_unique( \array_merge( $existing, $chapter_ids ) ) );
		return $args;
	}

	/**
	 * 取得所有章節 ID（含草稿、垃圾桶）
	 *
	 * @return array<int>
	 */
	private static function get_all_chapter_ids(): array {
		global $wpdb;
		/** @var array<string> $ids */
		$ids = $wpdb->get_col( // phpcs:ignore WordPress.DB.DirectDatabaseQuery
			$wpdb->prepare( "SELECT ID FROM {$wpdb->posts} WHERE post_type = %s", CPT::POST_TYPE )
		);
		return \array_map( 'intval', $ids );
	}

	/**
	 * 把 query var 轉成整數陣列
	 *
	 * @param mixed $value 值（int、逗號字串或陣列）.
	 * @return array<int>
	 */
	private static function to_int_list( $value ): array {
		$list = \is_array( $value ) ? $value : \wp_parse_id_list( \is_scalar( $value ) ? (string) $value : '' );
		return \array_map( static fn( $v ): int => \is_numeric( $v ) ? (int) $v : 0, $list );
	}

	/**
	 * 是否為 REST 請求
	 *
	 * @return bool
	 */
	private static function is_rest_request(): bool {
		if ( \function_exists( 'wp_is_serving_rest_request' ) ) {
			return \wp_is_serving_rest_request();
		}
		return \defined( 'REST_REQUEST' ) && REST_REQUEST;
	}
}
