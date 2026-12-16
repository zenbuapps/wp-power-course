<?php
/**
 * 學員查詢套用 include（Issue #273）
 *
 * 問題：加入學員視窗（course-exclude 模式，meta_value = "!{course_id}"）以「包含特定使用者」篩選時，
 * 前端送出 include[]，但 Student\Service\Query 沒有套用，表格仍列出整頁使用者，
 * 接著全選就會誤加第一頁的人。
 *
 * @group student
 * @group issue-273
 */

declare( strict_types=1 );

namespace Tests\Integration\Student;

use Tests\Integration\TestCase;
use J7\PowerCourse\Resources\Student\Service\Query;

/**
 * Class StudentQueryIncludeTest
 */
class StudentQueryIncludeTest extends TestCase {

	/** @var int 測試課程 ID */
	private int $course_id;

	/** @var array<int, int> 尚未加入課程的使用者 */
	private array $outsiders = [];

	/** @var int 已加入課程的學員 */
	private int $enrolled_id;

	/** 初始化依賴 */
	protected function configure_dependencies(): void {}

	/** 每個測試前建立資料 */
	public function set_up(): void {
		parent::set_up();

		$this->course_id = $this->create_course( [ 'post_title' => 'include 篩選測試課' ] );

		$this->outsiders = [];
		for ( $i = 0; $i < 5; $i++ ) {
			$this->outsiders[] = $this->factory()->user->create( [ 'user_login' => "include_out_{$i}_" . uniqid() ] );
		}

		$this->enrolled_id = $this->factory()->user->create( [ 'user_login' => 'include_in_' . uniqid() ] );
		$this->enroll_user_to_course( $this->enrolled_id, $this->course_id, 0 );
	}

	/**
	 * 建立加入學員視窗用的查詢（反查：尚未加入此課程者）
	 *
	 * @param array<string, mixed> $extra 額外參數
	 * @return Query
	 */
	private function exclude_query( array $extra = [] ): Query {
		return new Query(
			array_merge(
				[
					'meta_key'       => 'avl_course_ids',
					'meta_value'     => '!' . $this->course_id,
					'posts_per_page' => 20,
				],
				$extra
			)
		);
	}

	/**
	 * @test
	 * @group happy
	 */
	public function test_加入學員視窗_include兩位_只回這兩位且總數為2(): void {
		$target = [ (string) $this->outsiders[1], (string) $this->outsiders[3] ];
		$query  = $this->exclude_query( [ 'include' => $target ] );

		$ids = array_map( 'intval', $query->user_ids );
		sort( $ids );
		$expected = [ $this->outsiders[1], $this->outsiders[3] ];
		sort( $expected );

		$this->assertSame( $expected, $ids );
		$this->assertSame( 2, $query->get_pagination()->total );
	}

	/**
	 * @test
	 * @group edge
	 */
	public function test_include已加入課程者_不出現在加入學員視窗(): void {
		$query = $this->exclude_query( [ 'include' => [ (string) $this->enrolled_id, (string) $this->outsiders[0] ] ] );

		$this->assertSame( [ $this->outsiders[0] ], array_map( 'intval', $query->user_ids ) );
		$this->assertSame( 1, $query->get_pagination()->total );
	}

	/**
	 * @test
	 * @group edge
	 */
	public function test_include不存在的ID_回空結果(): void {
		$query = $this->exclude_query( [ 'include' => [ '999999999' ] ] );

		$this->assertSame( [], $query->user_ids );
		$this->assertSame( 0, $query->get_pagination()->total );
	}

	/**
	 * @test
	 * @group edge
	 */
	public function test_include全部不合法_回空結果而非全體使用者(): void {
		$query = $this->exclude_query( [ 'include' => [ 'abc', '0', '-1' ] ] );

		$this->assertSame( [], $query->user_ids );
		$this->assertSame( 0, $query->get_pagination()->total );
	}

	/**
	 * @test
	 * @group edge
	 */
	public function test_include逗號字串_同樣套用(): void {
		$query = $this->exclude_query( [ 'include' => $this->outsiders[2] . ',' . $this->outsiders[4] ] );

		$this->assertCount( 2, $query->user_ids );
		$this->assertSame( 2, $query->get_pagination()->total );
	}

	/**
	 * @test
	 * @group edge
	 */
	public function test_沒帶include或空字串_維持原本行為(): void {
		$without = $this->exclude_query();
		$empty   = $this->exclude_query( [ 'include' => '' ] );

		$this->assertSame( $without->get_pagination()->total, $empty->get_pagination()->total );
		$this->assertGreaterThanOrEqual( 5, $without->get_pagination()->total );
		$this->assertNotContains( (string) $this->enrolled_id, array_map( 'strval', $without->user_ids ) );
	}

	/**
	 * @test
	 * @group happy
	 */
	public function test_課程學員列表_include與課程條件取交集(): void {
		$query = new Query(
			[
				'meta_key'   => 'avl_course_ids',
				'meta_value' => (string) $this->course_id,
				'include'    => [ (string) $this->enrolled_id, (string) $this->outsiders[0] ],
			]
		);

		$this->assertSame( [ $this->enrolled_id ], array_map( 'intval', $query->user_ids ) );
		$this->assertSame( 1, $query->get_pagination()->total );
	}

	/**
	 * @test
	 * @group edge
	 */
	public function test_include搭配分頁_總數與頁數正確(): void {
		$query = $this->exclude_query(
			[
				'include'        => array_map( 'strval', $this->outsiders ),
				'posts_per_page' => 2,
				'paged'          => 3,
			]
		);

		$this->assertCount( 1, $query->user_ids );
		$pagination = $query->get_pagination();
		$this->assertSame( 5, $pagination->total );
		$this->assertSame( 3, $pagination->total_pages );
	}
}
