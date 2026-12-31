<?php
/**
 * 「我的課程」觀看期限文字與通行證 整合測試（Issue #470）
 *
 * 還能看的課程，期限要顯示真正讓學員能看的來源；只改文字，不改觀看判定。
 *
 * @group course
 * @group access-pass
 */

declare( strict_types=1 );

namespace Tests\Integration\Course;

use Tests\Integration\TestCase;
use J7\PowerCourse\Resources\AccessPass\Core\CPT;
use J7\PowerCourse\Resources\AccessPass\Service\Gate;
use J7\PowerCourse\Resources\AccessPass\Service\Repository;
use J7\PowerCourse\Utils\Course as CourseUtils;

/**
 * Class ExpiredLabelWithAccessPassTest
 */
class ExpiredLabelWithAccessPassTest extends TestCase {

	/** @var int 學員 */
	private int $user_id;

	/** @var int 課程 */
	private int $course_id;

	/** 初始化依賴（靜態 Service，不需注入） */
	protected function configure_dependencies(): void {
	}

	/** 建立學員與課程 */
	public function set_up(): void {
		parent::set_up();
		$this->user_id   = $this->factory()->user->create( [ 'role' => 'subscriber' ] );
		$this->course_id = $this->create_course( [ 'post_title' => '手沖咖啡完整課' ] );
		\wp_set_current_user( $this->user_id );
		Gate::flush_cache();
	}

	/** 清理持有表與快取 */
	public function tear_down(): void {
		global $wpdb;
		$wpdb->query( "DELETE FROM `{$wpdb->prefix}pc_user_access_pass`" ); // phpcs:ignore WordPress.DB
		Gate::flush_cache();
		\wp_set_current_user( 0 );
		parent::tear_down();
	}

	/**
	 * 建立通行證並發給學員
	 *
	 * @param string      $limit_type  期限類型
	 * @param string|null $expire_date 到期表達式
	 * @param int[]       $course_ids  指定課程；空陣列 = 全站
	 */
	private function give_pass( string $limit_type, ?string $expire_date = null, array $course_ids = [] ): void {
		$pass_id = $this->factory()->post->create(
			[
				'post_type'   => CPT::POST_TYPE,
				'post_status' => 'publish',
			]
		);
		\update_post_meta( $pass_id, 'scope_type', $course_ids ? 'specific' : 'all' );
		\update_post_meta( $pass_id, 'limit_type', $limit_type );
		\update_post_meta( $pass_id, 'access_pass_status', 'active' );
		foreach ( $course_ids as $course_id ) {
			\add_post_meta( $pass_id, 'scope_course_ids', $course_id );
		}
		Repository::insert_or_update( $this->user_id, $pass_id, null, $expire_date );
	}

	/** 取得期限文字 */
	private function label(): string {
		return CourseUtils::get_expired_label( \wc_get_product( $this->course_id ), $this->user_id );
	}

	/**
	 * 「至 {時間}」文字
	 *
	 * @param int $timestamp 到期時間
	 */
	private function until( int $timestamp ): string {
		return sprintf( \__( 'Until %s', 'power-course' ), \wp_date( 'Y/m/d H:i', $timestamp ) );
	}

	/** @test */
	public function test_單堂已到期_持有無期限通行證_顯示永不過期(): void {
		$this->enroll_user_to_course( $this->user_id, $this->course_id, \time() - DAY_IN_SECONDS );
		$this->give_pass( 'unlimited' );

		$this->assertSame( \__( 'No expiration', 'power-course' ), $this->label() );
		$this->assertSame( \__( 'Available', 'power-course' ), CourseUtils::get_avl_status( \wc_get_product( $this->course_id ), $this->user_id )['label'] );
	}

	/** @test */
	public function test_單堂已到期_持有有期限通行證_顯示通行證到期日(): void {
		$expire = \time() + 30 * DAY_IN_SECONDS;
		$this->enroll_user_to_course( $this->user_id, $this->course_id, \time() - DAY_IN_SECONDS );
		$this->give_pass( 'fixed', (string) $expire );

		$this->assertSame( $this->until( $expire ), $this->label() );
	}

	/** @test */
	public function test_多張通行證_顯示期限最晚的_不看已過期與不涵蓋的(): void {
		$latest = \time() + 60 * DAY_IN_SECONDS;
		$this->enroll_user_to_course( $this->user_id, $this->course_id, \time() - DAY_IN_SECONDS );
		$this->give_pass( 'assigned', (string) ( \time() + 10 * DAY_IN_SECONDS ) );
		$this->give_pass( 'fixed', (string) $latest, [ $this->course_id ] );
		$this->give_pass( 'fixed', (string) ( \time() - DAY_IN_SECONDS ) );
		$this->give_pass( 'unlimited', null, [ $this->create_course( [ 'post_title' => '別的課' ] ) ] );

		$this->assertSame( $this->until( $latest ), $this->label() );
	}

	/** @test */
	public function test_單堂已到期_通行證也到期或沒有通行證_顯示原本的已到期文字(): void {
		$expire = \time() - DAY_IN_SECONDS;
		$this->enroll_user_to_course( $this->user_id, $this->course_id, $expire );
		$expected = sprintf( \__( 'Your course access expired on %s', 'power-course' ), \wp_date( 'Y/m/d H:i', $expire ) );
		$this->assertSame( $expected, $this->label() );

		$this->give_pass( 'fixed', (string) ( \time() - 60 ) );
		$this->assertSame( $expected, $this->label() );
		$this->assertTrue( CourseUtils::is_expired( \wc_get_product( $this->course_id ), $this->user_id ), '觀看判定不變' );
	}

	/** @test */
	public function test_單堂未到期_期限與修改前相同(): void {
		$expire = \time() + 5 * DAY_IN_SECONDS;
		$this->enroll_user_to_course( $this->user_id, $this->course_id, $expire );
		$this->assertSame( $this->until( $expire ), $this->label() );

		// 單堂仍有效時，就算另外持有通行證也維持顯示單堂的期限
		$this->give_pass( 'unlimited' );
		$this->assertSame( $this->until( $expire ), $this->label() );
	}

	/** @test */
	public function test_單堂無期限_顯示永不過期(): void {
		$this->enroll_user_to_course( $this->user_id, $this->course_id, 0 );
		$this->give_pass( 'fixed', (string) ( \time() + DAY_IN_SECONDS ) );
		$this->assertSame( \__( 'No expiration', 'power-course' ), $this->label() );
	}

	/** @test */
	public function test_沒有單堂授權_只靠通行證_顯示通行證到期日(): void {
		$expire = \time() + 7 * DAY_IN_SECONDS;
		$this->give_pass( 'fixed', (string) $expire );
		$this->assertSame( $this->until( $expire ), $this->label() );
	}

	/** @test */
	public function test_單堂跟隨訂閱已失效_沒裝訂閱外掛_靠通行證仍顯示通行證期限(): void {
		$this->enroll_user_to_course( $this->user_id, $this->course_id, 'subscription_999999' );
		$this->give_pass( 'unlimited' );
		$this->assertSame( \__( 'No expiration', 'power-course' ), $this->label() );
	}
}
