<?php
/**
 * 章節內容存取防護整合測試
 *
 * 章節觀看權限只在上課頁模板檢查，WordPress 其他原生輸出管道必須另外收斂。
 * 本測試逐一驗證：沒有編輯權限的使用者（訪客、已購學員、未購買會員）
 * 無法經由 REST / 搜尋 / feed / oEmbed / sitemap / 留言 / 附件等管道取得章節內容；
 * 管理員照常可用；上課頁與永久連結行為不變。
 *
 * @group chapter
 * @group security
 */

declare( strict_types=1 );

namespace Tests\Integration\Chapter;

use Tests\Integration\TestCase;
use J7\PowerCourse\Resources\Chapter\Core\CPT;
use J7\PowerCourse\Resources\Chapter\Core\ContentGuard;
use J7\PowerCourse\Utils\Course as CourseUtils;
use J7\PowerCourse\Resources\Chapter\Utils\Utils as ChapterUtils;

/**
 * Class ChapterContentGuardTest
 */
class ChapterContentGuardTest extends TestCase {

	private const PAID_MARKER  = 'PAIDCONTENT-guard-marker';
	private const TITLE_MARKER = 'GuardChapterTitleMarker';

	/** @var int 課程 ID */
	private int $course_id;

	/** @var int 頂層章節 ID */
	private int $chapter_id;

	/** @var int 子章節 ID */
	private int $sub_chapter_id;

	/** @var int 一般文章 ID（對照組） */
	private int $public_post_id;

	/** @var int 章節上的留言 ID */
	private int $chapter_comment_id;

	/** @var int 章節上的附件 ID */
	private int $chapter_attachment_id;

	/** @var int 管理員 */
	private int $admin_id;

	/** @var int 已購學員 */
	private int $student_id;

	/** @var int 未購買會員 */
	private int $member_id;

	protected function configure_dependencies(): void {
	}

	public function set_up(): void {
		parent::set_up();

		$this->admin_id   = $this->factory()->user->create( [ 'role' => 'administrator' ] );
		$this->student_id = $this->factory()->user->create( [ 'role' => 'subscriber' ] );
		$this->member_id  = $this->factory()->user->create( [ 'role' => 'subscriber' ] );

		$this->course_id      = $this->create_course( [ 'post_title' => 'Guard course', 'price' => '1000' ] );
		$this->chapter_id     = $this->create_chapter(
			$this->course_id,
			[
				'post_title'   => self::TITLE_MARKER . ' top',
				'post_content' => '<p>' . self::PAID_MARKER . ' top</p>',
			]
		);
		$this->sub_chapter_id = $this->create_chapter(
			$this->course_id,
			[
				'post_title'   => self::TITLE_MARKER . ' sub',
				'post_content' => '<p>' . self::PAID_MARKER . ' sub</p>',
				'post_parent'  => $this->chapter_id,
			]
		);

		$this->public_post_id = $this->factory()->post->create(
			[
				'post_title'   => 'Public post ' . self::TITLE_MARKER,
				'post_content' => 'public body ' . self::PAID_MARKER,
				'post_status'  => 'publish',
			]
		);

		$this->chapter_comment_id = $this->factory()->comment->create(
			[
				'comment_post_ID'  => $this->sub_chapter_id,
				'comment_content'  => 'chapter comment marker',
				'comment_approved' => 1,
			]
		);

		$this->chapter_attachment_id = $this->factory()->attachment->create(
			[
				'post_title'     => 'chapter attachment',
				'post_parent'    => $this->sub_chapter_id,
				'post_mime_type' => 'application/pdf',
				'file'           => 'chapter.pdf',
			]
		);

		$this->enroll_user_to_course( $this->student_id, $this->course_id, 0 );

		\wp_set_current_user( 0 );
	}

	public function tear_down(): void {
		\wp_set_current_user( 0 );
		\remove_all_filters( 'power_course_can_read_chapter_via_rest' );
		parent::tear_down();
	}

	// ========== helpers ==========

	/**
	 * 發 REST 請求
	 *
	 * @param string               $route  路由.
	 * @param array<string, mixed> $params 參數.
	 * @return \WP_REST_Response
	 */
	private function rest_get( string $route, array $params = [] ): \WP_REST_Response {
		$request = new \WP_REST_Request( 'GET', $route );
		foreach ( $params as $key => $value ) {
			$request->set_param( $key, $value );
		}
		return \rest_get_server()->dispatch( $request );
	}

	/**
	 * 發 wp/v2/search 請求，只驗 rest_post_search_query 這層
	 *
	 * 真實 REST 請求（REST_REQUEST = true）時，前台列表防護（pre_get_posts）會跳過；
	 * PHPUnit 直接 dispatch 不會定義 REST_REQUEST，所以這裡暫時拿掉 pre_get_posts 那層，
	 * 確保驗到的是 REST filter 本身，而不是被前台防護順便擋掉。
	 *
	 * @param array<string, mixed> $params 參數.
	 * @return \WP_REST_Response
	 */
	private function rest_search( array $params ): \WP_REST_Response {
		\remove_action( 'pre_get_posts', [ ContentGuard::class, 'exclude_from_listing_queries' ], 10 );
		try {
			return $this->rest_get( '/wp/v2/search', $params );
		} finally {
			\add_action( 'pre_get_posts', [ ContentGuard::class, 'exclude_from_listing_queries' ], 10, 1 );
		}
	}

	/**
	 * 把回應序列化成字串，方便檢查是否含敏感內容
	 *
	 * @param \WP_REST_Response $response 回應.
	 * @return string
	 */
	private function response_text( \WP_REST_Response $response ): string {
		return (string) \wp_json_encode( \rest_get_server()->response_to_data( $response, false ) );
	}

	/**
	 * 不能讀章節的使用者
	 *
	 * @return array<string, array{0: string}>
	 */
	public function non_editor_provider(): array {
		return [
			'訪客'     => [ 'guest' ],
			'已購學員' => [ 'student' ],
			'未購買會員' => [ 'member' ],
		];
	}

	/**
	 * 切換使用者
	 *
	 * @param string $who guest|student|member|admin.
	 */
	private function login_as( string $who ): void {
		$map = [
			'guest'   => 0,
			'student' => $this->student_id,
			'member'  => $this->member_id,
			'admin'   => $this->admin_id,
		];
		\wp_set_current_user( $map[ $who ] );
	}

	/**
	 * 取得目前主查詢的 post ID
	 *
	 * @return array<int>
	 */
	private function main_query_ids(): array {
		global $wp_query;
		return \array_map( static fn( $p ) => (int) ( $p instanceof \WP_Post ? $p->ID : $p ), (array) $wp_query->posts );
	}

	// ========== REST wp/v2/pc_chapter ==========

	/**
	 * @dataProvider non_editor_provider
	 * @param string $who 使用者.
	 */
	public function test_無編輯權限者無法經由wp_v2_pc_chapter讀取章節( string $who ): void {
		$this->login_as( $who );

		$routes = [
			[ '/wp/v2/pc_chapter', [] ],
			[ '/wp/v2/pc_chapter', [ 'search' => self::PAID_MARKER ] ],
			[ '/wp/v2/pc_chapter/' . $this->sub_chapter_id, [] ],
			[ '/wp/v2/pc_chapter/' . $this->sub_chapter_id, [ 'context' => 'embed' ] ],
			[ '/wp/v2/pc_chapter/' . $this->sub_chapter_id . '/autosaves', [] ],
		];

		foreach ( $routes as [ $route, $params ] ) {
			$response = $this->rest_get( $route, $params );
			$this->assertContains( $response->get_status(), [ 401, 403 ], "{$route} 應拒絕 {$who}" );
			$this->assertStringNotContainsString( self::PAID_MARKER, $this->response_text( $response ), "{$route} 不得回傳章節內容" );
		}

		$expected_status = 'guest' === $who ? 401 : 403;
		$this->assertSame( $expected_status, $this->rest_get( '/wp/v2/pc_chapter' )->get_status() );
	}

	public function test_管理員可以經由wp_v2_pc_chapter讀取與編輯章節(): void {
		$this->login_as( 'admin' );

		$list = $this->rest_get( '/wp/v2/pc_chapter' );
		$this->assertSame( 200, $list->get_status() );
		$this->assertStringContainsString( self::PAID_MARKER, $this->response_text( $list ) );

		$item = $this->rest_get( '/wp/v2/pc_chapter/' . $this->sub_chapter_id, [ 'context' => 'edit' ] );
		$this->assertSame( 200, $item->get_status() );
		$this->assertStringContainsString( self::PAID_MARKER, $this->response_text( $item ) );
	}

	public function test_filter可以放行REST讀取(): void {
		\add_filter( 'power_course_can_read_chapter_via_rest', '__return_true' );

		$response = $this->rest_get( '/wp/v2/pc_chapter/' . $this->sub_chapter_id );
		$this->assertSame( 200, $response->get_status() );
	}

	public function test_其他REST路由不受影響(): void {
		$response = $this->rest_get( '/wp/v2/posts/' . $this->public_post_id );
		$this->assertSame( 200, $response->get_status() );
	}

	// ========== REST wp/v2/search ==========

	/**
	 * @dataProvider non_editor_provider
	 * @param string $who 使用者.
	 */
	public function test_無編輯權限者的wp_v2_search搜不到章節( string $who ): void {
		$this->login_as( $who );

		$all = $this->rest_search( [ 'search' => self::TITLE_MARKER ] );
		$this->assertSame( 200, $all->get_status() );
		$ids = \wp_list_pluck( (array) $all->get_data(), 'id' );
		$this->assertContains( $this->public_post_id, $ids, '一般文章仍應搜得到' );
		$this->assertNotContains( $this->chapter_id, $ids );
		$this->assertNotContains( $this->sub_chapter_id, $ids );

		$only_chapter = $this->rest_search(
			[
				'search'  => self::TITLE_MARKER,
				'subtype' => CPT::POST_TYPE,
			]
		);
		$this->assertSame( [], (array) $only_chapter->get_data(), '只搜章節時應為空，而不是退回搜 post' );
	}

	public function test_管理員的wp_v2_search搜得到章節(): void {
		$this->login_as( 'admin' );

		$response = $this->rest_search( [ 'search' => self::TITLE_MARKER ] );
		$ids      = \wp_list_pluck( (array) $response->get_data(), 'id' );
		$this->assertContains( $this->sub_chapter_id, $ids, (string) \wp_json_encode( $response->get_data() ) );
	}

	// ========== REST 留言 / 附件 ==========

	/**
	 * @dataProvider non_editor_provider
	 * @param string $who 使用者.
	 */
	public function test_無編輯權限者無法經由REST讀取章節上的留言與附件( string $who ): void {
		$this->login_as( $who );

		$comments = $this->rest_get( '/wp/v2/comments', [ 'post' => $this->sub_chapter_id ] );
		$this->assertSame( [], (array) $comments->get_data() );

		$all_comments = $this->rest_get( '/wp/v2/comments' );
		$this->assertNotContains( $this->chapter_comment_id, \wp_list_pluck( (array) $all_comments->get_data(), 'id' ) );

		$single_comment = $this->rest_get( '/wp/v2/comments/' . $this->chapter_comment_id );
		$this->assertContains( $single_comment->get_status(), [ 401, 403 ] );

		$media = $this->rest_get( '/wp/v2/media', [ 'parent' => $this->sub_chapter_id ] );
		$this->assertSame( [], (array) $media->get_data() );

		$all_media = $this->rest_get( '/wp/v2/media' );
		$this->assertNotContains( $this->chapter_attachment_id, \wp_list_pluck( (array) $all_media->get_data(), 'id' ) );

		$single_media = $this->rest_get( '/wp/v2/media/' . $this->chapter_attachment_id );
		$this->assertContains( $single_media->get_status(), [ 401, 403 ] );
	}

	public function test_管理員可以經由REST讀取章節上的留言與附件(): void {
		$this->login_as( 'admin' );

		$comments = $this->rest_get( '/wp/v2/comments', [ 'post' => $this->sub_chapter_id ] );
		$this->assertContains( $this->chapter_comment_id, \wp_list_pluck( (array) $comments->get_data(), 'id' ) );

		$media = $this->rest_get( '/wp/v2/media', [ 'parent' => $this->sub_chapter_id ] );
		$this->assertContains( $this->chapter_attachment_id, \wp_list_pluck( (array) $media->get_data(), 'id' ) );
	}

	// ========== 前台搜尋 / feed / 列表 ==========

	/**
	 * @dataProvider non_editor_provider
	 * @param string $who 使用者.
	 */
	public function test_站內搜尋不會列出章節( string $who ): void {
		$this->login_as( $who );

		$this->go_to( \home_url( '/?s=' . self::TITLE_MARKER ) );
		$ids = $this->main_query_ids();
		$this->assertContains( $this->public_post_id, $ids, '一般文章仍應搜得到' );
		$this->assertNotContains( $this->sub_chapter_id, $ids );

		$this->go_to( \home_url( '/?s=' . self::TITLE_MARKER . '&post_type=' . CPT::POST_TYPE ) );
		$this->assertSame( [], $this->main_query_ids() );
	}

	public function test_搜尋feed與文章類型feed不會輸出章節(): void {
		foreach ( [
			'/?s=' . self::PAID_MARKER . '&feed=rss2',
			'/?feed=rss2&post_type=' . CPT::POST_TYPE,
			'/?feed=atom&post_type=' . CPT::POST_TYPE,
		] as $path ) {
			$this->go_to( \home_url( $path ) );
			$this->assertTrue( \is_feed(), "{$path} 應為 feed" );
			$this->assertNotContains( $this->sub_chapter_id, $this->main_query_ids(), $path );
			$this->assertNotContains( $this->chapter_id, $this->main_query_ids(), $path );
		}
	}

	public function test_文章類型列表與作者列表不會列出章節(): void {
		foreach ( [
			'/?post_type=' . CPT::POST_TYPE,
			'/?author=' . (int) \get_post_field( 'post_author', $this->sub_chapter_id ) . '&post_type=' . CPT::POST_TYPE,
		] as $path ) {
			$this->go_to( \home_url( $path ) );
			$this->assertNotContains( $this->sub_chapter_id, $this->main_query_ids(), $path );
		}
	}

	public function test_章節CPT設為不參與搜尋但仍維持公開可查詢(): void {
		$object = \get_post_type_object( CPT::POST_TYPE );
		$this->assertInstanceOf( \WP_Post_Type::class, $object );
		$this->assertTrue( $object->exclude_from_search );
		$this->assertTrue( $object->public, '上課頁永久連結需要 public' );
		$this->assertTrue( $object->publicly_queryable, '上課頁永久連結需要 publicly_queryable' );
		$this->assertTrue( $object->show_in_rest, '後台 Gutenberg / Elementor 需要 show_in_rest' );
	}

	public function test_post_type_any的查詢不含章節(): void {
		$query = new \WP_Query(
			[
				'post_type' => 'any',
				's'         => self::TITLE_MARKER,
				'fields'    => 'ids',
			]
		);
		$this->assertNotContains( $this->sub_chapter_id, \array_map( 'intval', $query->posts ) );
	}

	public function test_外掛自己的章節查詢不受影響(): void {
		$query = new \WP_Query(
			[
				'post_type'      => CPT::POST_TYPE,
				'posts_per_page' => -1,
				'fields'         => 'ids',
			]
		);
		$ids = \array_map( 'intval', $query->posts );
		$this->assertContains( $this->chapter_id, $ids );
		$this->assertContains( $this->sub_chapter_id, $ids );
	}

	// ========== 留言 feed / 最新留言 ==========

	public function test_全站留言feed不含章節上的留言(): void {
		$this->go_to( \home_url( '/?feed=comments-rss2' ) );
		global $wp_query;
		$comment_ids = \array_map( static fn( $c ) => (int) $c->comment_ID, (array) $wp_query->comments );
		$this->assertNotContains( $this->chapter_comment_id, $comment_ids );
	}

	public function test_單一章節的留言feed為空(): void {
		$this->go_to( \add_query_arg( 'feed', 'rss2', \get_permalink( $this->sub_chapter_id ) ) );
		global $wp_query;
		$this->assertSame( [], (array) $wp_query->comments );
	}

	public function test_最新留言小工具不含章節上的留言(): void {
		/** @var array<string, mixed> $args */
		$args     = \apply_filters( 'widget_comments_args', [ 'number' => 50, 'status' => 'approve' ], [] );
		$comments = \get_comments( $args );
		$ids      = \array_map( static fn( $c ) => (int) $c->comment_ID, (array) $comments );
		$this->assertNotContains( $this->chapter_comment_id, $ids );
	}

	// ========== oEmbed / embed / sitemap ==========

	public function test_章節不提供oEmbed(): void {
		$response = $this->rest_get( '/oembed/1.0/embed', [ 'url' => \get_permalink( $this->sub_chapter_id ) ] );
		$this->assertSame( 404, $response->get_status() );
		$url = (string) \get_permalink( $this->sub_chapter_id );
		$this->assertSame( 0, \apply_filters( 'oembed_request_post_id', $this->sub_chapter_id, $url ) );
		$this->assertSame( $this->public_post_id, \apply_filters( 'oembed_request_post_id', $this->public_post_id, (string) \get_permalink( $this->public_post_id ) ) );
	}

	public function test_章節的embed頁回404(): void {
		$this->go_to( \add_query_arg( 'embed', 'true', \get_permalink( $this->sub_chapter_id ) ) );
		$this->assertTrue( \is_embed() );
		$this->assertNotFalse(
			\has_action( 'template_redirect', [ ContentGuard::class, 'disable_embed_template' ] ),
			'embed 防護必須掛在 template_redirect'
		);

		ContentGuard::disable_embed_template();

		$this->assertTrue( \is_404() );
		// embed 模板以 have_posts() 決定是否輸出文章，404 時不能還留著章節
		$this->assertFalse( \have_posts() );
		$this->assertSame( [], $GLOBALS['wp_query']->posts );
		$this->assertNull( $GLOBALS['post'] ?? null );

		\ob_start();
		require ABSPATH . WPINC . '/theme-compat/embed.php';
		$html = (string) \ob_get_clean();
		$this->assertStringNotContainsString( 'post-' . $this->sub_chapter_id, $html );
		$this->assertStringNotContainsString( (string) \get_the_title( $this->sub_chapter_id ), $html );
	}

	public function test_一般文章的embed頁不受影響(): void {
		$this->go_to( \add_query_arg( 'embed', 'true', \get_permalink( $this->public_post_id ) ) );

		ContentGuard::disable_embed_template();

		$this->assertFalse( \is_404() );
	}

	/**
	 * 切換成漂亮永久連結，並重新註冊章節 CPT 讓 /classroom/ 的 rewrite 規則生效
	 */
	private function use_pretty_permalinks(): void {
		$this->set_permalink_structure( '/%postname%/' );
		CPT::register_cpt();
		\flush_rewrite_rules( false );
	}

	// ========== 404 猜測轉址 ==========

	public function test_章節網址404時仍會猜測轉址到該章節(): void {
		$this->use_pretty_permalinks();
		$slug = (string) \get_post_field( 'post_name', $this->chapter_id );

		// 舊版或外部連結常見的「課程 slug / 章節 slug」形式，找不到時要轉到章節本身
		$this->go_to( \home_url( '/classroom/guard-course-old-path/' . $slug . '/' ) );
		$this->assertTrue( \is_404() );
		$this->assertSame( CPT::POST_TYPE, \get_query_var( 'post_type' ) );
		$this->assertStringContainsString( '/classroom/', (string) \get_permalink( $this->chapter_id ) );
		$this->assertSame( \get_permalink( $this->chapter_id ), \redirect_guess_404_permalink() );
	}

	public function test_猜測轉址不會導向未發佈的章節(): void {
		$this->use_pretty_permalinks();
		$draft_id = $this->create_chapter(
			$this->course_id,
			[
				'post_title'  => 'guard draft chapter',
				'post_name'   => 'guard-draft-chapter',
				'post_status' => 'draft',
			]
		);
		$this->assertGreaterThan( 0, $draft_id );

		$this->go_to( \home_url( '/classroom/guard-course-old-path/guard-draft-chapter/' ) );
		$this->assertTrue( \is_404() );
		$this->assertFalse( \redirect_guess_404_permalink() );
	}

	public function test_一般文章的猜測轉址不受影響(): void {
		$this->use_pretty_permalinks();
		$slug = (string) \get_post_field( 'post_name', $this->public_post_id );

		$this->go_to( \home_url( '/' . \substr( $slug, 0, 8 ) . '/' ) );
		$this->assertTrue( \is_404() );
		$this->assertSame( \get_permalink( $this->public_post_id ), \redirect_guess_404_permalink() );
	}

	public function test_sitemap不列出章節(): void {
		$provider = \wp_sitemaps_get_server()->registry->get_provider( 'posts' );
		$this->assertNotNull( $provider );
		$subtypes = $provider->get_object_subtypes();
		$this->assertArrayNotHasKey( CPT::POST_TYPE, $subtypes );
		$this->assertArrayHasKey( 'post', $subtypes );
	}

	// ========== 既有行為不變 ==========

	public function test_章節永久連結仍解析為單一章節(): void {
		$this->go_to( \get_permalink( $this->sub_chapter_id ) );

		$this->assertTrue( \is_singular( CPT::POST_TYPE ) );
		$this->assertSame( $this->sub_chapter_id, \get_queried_object_id() );
	}

	public function test_上課頁觀看權限判斷不變(): void {
		$this->assertTrue( CourseUtils::is_avl( $this->course_id, $this->student_id ), '已購學員可觀看' );
		$this->assertTrue( ChapterUtils::is_avl( $this->sub_chapter_id, $this->student_id ) );
		$this->assertFalse( CourseUtils::is_avl( $this->course_id, $this->member_id ), '未購買不可觀看' );
		$this->assertFalse( ChapterUtils::is_avl( $this->sub_chapter_id, $this->member_id ) );
	}
}
