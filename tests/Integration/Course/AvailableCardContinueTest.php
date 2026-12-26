<?php
/**
 * 「我的課程」卡片顯示「繼續上課：章節名稱」整合測試（Issue #419）
 *
 * @group course
 * @group issue-419
 */

declare( strict_types=1 );

namespace Tests\Integration\Course;

use Tests\Integration\TestCase;
use J7\PowerCourse\Plugin;
use J7\PowerCourse\Resources\Course\MetaCRUD as AVLCourseMeta;

/**
 * Class AvailableCardContinueTest
 * 直接渲染 card/available 模板，斷言「繼續上課」這一行與卡片連結
 */
class AvailableCardContinueTest extends TestCase {

	/** @var string 「繼續上課」這一行的專屬 class */
	private const CONTINUE_CLASS = 'pc-course-card__continue';

	/** @var int 測試課程 ID */
	private int $course_id;

	/** @var int 測試學員 ID */
	private int $user_id;

	/**
	 * 初始化依賴
	 */
	protected function configure_dependencies(): void {
		// 無需額外依賴，直接渲染模板
	}

	/**
	 * 每個測試前建立課程與登入中的學員
	 */
	public function set_up(): void {
		parent::set_up();

		$this->course_id = $this->create_course(
			[
				'post_title' => '繼續上課測試課程',
				'_is_course' => 'yes',
			]
		);
		$this->user_id   = $this->factory()->user->create();
		$this->enroll_user_to_course( $this->user_id, $this->course_id );
		\wp_set_current_user( $this->user_id );
	}

	/**
	 * 建立章節並設為上次觀看章節
	 *
	 * @param array<string, mixed> $args 章節參數
	 * @return int 章節 ID
	 */
	private function create_last_visited_chapter( array $args = [] ): int {
		$chapter_id = $this->create_chapter( $this->course_id, $args );
		AVLCourseMeta::update(
			$this->course_id,
			$this->user_id,
			'last_visit_info',
			[
				'chapter_id'    => $chapter_id,
				'last_visit_at' => \wp_date( 'Y-m-d H:i:s' ),
			]
		);
		return $chapter_id;
	}

	/**
	 * 渲染卡片；PHPUnit 設定 convertWarningsToExceptions，有 PHP 警告就會直接失敗
	 *
	 * @return string
	 */
	private function render_card(): string {
		$html = Plugin::load_template(
			'card/available',
			[ 'product' => \wc_get_product( $this->course_id ) ],
			false
		);
		$this->assertStringContainsString( 'pc-course-card__name', (string) $html, '卡片本體應正常渲染' );
		return (string) $html;
	}

	/**
	 * @test
	 * @group happy
	 */
	public function test_有觀看紀錄時顯示章節名稱且全部連結指向同一章節(): void {
		$this->create_chapter( $this->course_id, [ 'post_title' => '第一章' ] );
		$chapter_id = $this->create_last_visited_chapter( [ 'post_title' => '第二章 迴圈' ] );

		$html = $this->render_card();

		$this->assertStringContainsString( '>繼續上課：第二章 迴圈</a>', $html );
		\preg_match_all( '/<a href="([^"]+)"/', $html, $matches );
		$this->assertCount( 3, $matches[1], '封面、課程名稱、繼續上課共三個連結' );
		$this->assertSame(
			[ \esc_url( (string) \get_permalink( $chapter_id ) ) ],
			\array_values( \array_unique( $matches[1] ) ),
			'卡片上所有連結都應進入上次觀看的章節'
		);
	}

	/**
	 * @test
	 * @group edge
	 */
	public function test_沒有觀看紀錄時不顯示(): void {
		$chapter_id = $this->create_chapter( $this->course_id, [ 'post_title' => '第一章' ] );

		$html = $this->render_card();

		$this->assertStringNotContainsString( self::CONTINUE_CLASS, $html );
		$this->assertStringContainsString( \esc_url( (string) \get_permalink( $chapter_id ) ), $html, '連結維持導向第一章' );
	}

	/**
	 * @test
	 * @group edge
	 * @dataProvider provide_unavailable_status
	 *
	 * @param string $status 章節狀態
	 */
	public function test_章節未發佈時不顯示( string $status ): void {
		$this->create_last_visited_chapter(
			[
				'post_title'  => '未公開章節',
				'post_status' => $status,
			]
		);

		$html = $this->render_card();

		$this->assertStringNotContainsString( self::CONTINUE_CLASS, $html );
		$this->assertStringNotContainsString( '未公開章節', $html );
	}

	/**
	 * @return array<string, array{string}>
	 */
	public function provide_unavailable_status(): array {
		return [
			'草稿'   => [ 'draft' ],
			'垃圾桶' => [ 'trash' ],
			'私密'   => [ 'private' ],
		];
	}

	/**
	 * @test
	 * @group edge
	 */
	public function test_章節已刪除時不顯示(): void {
		$chapter_id = $this->create_last_visited_chapter( [ 'post_title' => '已刪除章節' ] );
		\wp_delete_post( $chapter_id, true );

		$this->assertStringNotContainsString( self::CONTINUE_CLASS, $this->render_card() );
	}

	/**
	 * @test
	 * @group edge
	 */
	public function test_章節沒有名稱時不顯示(): void {
		$chapter_id = $this->create_last_visited_chapter( [ 'post_title' => '暫時名稱' ] );
		global $wpdb;
		$wpdb->update( $wpdb->posts, [ 'post_title' => '' ], [ 'ID' => $chapter_id ] );
		\clean_post_cache( $chapter_id );

		$this->assertStringNotContainsString( self::CONTINUE_CLASS, $this->render_card() );
	}

	/**
	 * @test
	 * @group security
	 */
	public function test_章節名稱含特殊字元與標籤時跳脫輸出(): void {
		$chapter_id = $this->create_last_visited_chapter( [ 'post_title' => '暫時名稱' ] );
		global $wpdb;
		$wpdb->update( $wpdb->posts, [ 'post_title' => '100% <img src=x onerror=alert(1)>A"B & C' ], [ 'ID' => $chapter_id ] );
		\clean_post_cache( $chapter_id );

		$html = $this->render_card();

		$this->assertStringContainsString( '繼續上課：100% A', $html, '名稱中的 % 不得被當成 sprintf 佔位符' );
		$this->assertStringNotContainsString( 'onerror', $html );
		$this->assertDoesNotMatchRegularExpression( '/title="[^"]*A"B/', $html, 'title 屬性內的引號必須跳脫' );
	}
}
