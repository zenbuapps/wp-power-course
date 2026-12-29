<?php
/**
 * Email Trigger At Helper
 */

declare( strict_types=1 );

namespace J7\PowerCourse\PowerEmail\Resources\Email\Trigger;

/**
 * Class At 觸發發信時機點
 */
final class AtHelper {

	// 六個時機點
	const COURSE_GRANTED     = 'course_granted';
	const COURSE_FINISHED    = 'course_finish';
	const COURSE_LAUNCHED    = 'course_launch';
	const CHAPTER_ENTERED    = 'chapter_enter';
	const CHAPTER_FINISHED   = 'chapter_finish';
	const ORDER_CREATED      = 'order_created'; // 目前 email 沒有這個 trigger
	const CHAPTER_UNFINISHED = 'chapter_unfinished'; // 目前 email 沒有這個 trigger
	const COURSE_REMOVED     = 'course_removed'; // 目前 email 沒有這個 trigger
	const UPDATE_STUDENT     = 'update_student'; // 目前 email 沒有這個 trigger
	const ACCESS_PASS_EXPIRING = 'access_pass_expiring'; // 課程通行證到期前 N 天（由 AccessPass\Service\ExpiringNotifier 每日掃描觸發）
	const ASSIGNMENT_GRADED    = 'assignment_graded'; // 作業批改為 pass / fail 時（由 Assignment\Service\Grading 觸發）
	const ASSIGNMENT_DUE_SOON  = 'assignment_due_soon'; // 作業截止前（由 Assignment\Service\DueReminder 每日掃描觸發）
	/**
	 * 允許的時機點
	 *
	 * @var array<string>
	 */
	public static array $allowed_slugs = [
		self::COURSE_GRANTED,
		self::COURSE_FINISHED,
		self::COURSE_LAUNCHED,
		self::CHAPTER_ENTERED,
		self::CHAPTER_FINISHED,
		self::ORDER_CREATED, // 目前 email 沒有這個 trigger
		self::CHAPTER_UNFINISHED, // 目前 email 沒有這個 trigger
		self::COURSE_REMOVED, // 目前 email 沒有這個 trigger
		self::UPDATE_STUDENT, // 目前 email 沒有這個 trigger
		self::ACCESS_PASS_EXPIRING,
		self::ASSIGNMENT_GRADED,
		self::ASSIGNMENT_DUE_SOON,
	];

	/**
	 * 時機點 label，init 之前建立的實例會延後到第一次讀取才取翻譯，見 init()
	 *
	 * @var string 時機點 label
	 */
	public string $label = '';

	/**
	 * @var string 觸發發信時機點 hook Action Scheduler hook
	 */
	public string $hook = '';

	/**
	 * @var string {slug}_at 為達成條件的時間點 meta key 名稱
	 */
	public string $meta_key_at = '';

	/**
	 * @var string {slug}_sent_at 為發信時間點 meta key 名稱
	 */
	public string $meta_key_sent_at = '';

	/**
	 * Constructor
	 *
	 * @param string $slug 時機點 slug
	 */
	public function __construct( public string $slug ) {
		$this->init();
	}

	/**
	 * 初始化
	 *
	 * @return void
	 */
	private function init(): void {
		$this->validate_slug( $this->slug );
		if ( \did_action( 'init' ) ) {
			$this->set_label();
		} else {
			// At 在 plugins_loaded 就會建立實例來取 hook 名稱，此時取翻譯會觸發
			// 「textdomain 太早載入」的 notice（#445）。先 unset，第一次讀取 label 時由 __get() 補上
			unset( $this->label );
		}
		// 觸發發信時機點
		$this->hook = "power_email_send_{$this->slug}";
		// 達成條件的時間點
		$this->meta_key_at = "{$this->slug}_at";
		// 發信時間點
		$this->meta_key_sent_at = "{$this->slug}_sent_at";
	}

	/**
	 * 第一次讀取尚未設定的 label 時才取翻譯，之後就是一般屬性
	 *
	 * @param string $name 屬性名稱
	 * @return mixed
	 */
	public function __get( string $name ): mixed {
		if ( 'label' === $name ) {
			$this->set_label();
		}
		// 其他名稱維持 PHP 原本「未定義屬性」的 warning
		return $this->$name;
	}

	/**
	 * 讓 isset() 與 empty() 對尚未設定的 label 維持原本的結果
	 *
	 * @param string $name 屬性名稱
	 * @return bool
	 */
	public function __isset( string $name ): bool {
		return 'label' === $name;
	}

	/**
	 * 取得時機點的 label
	 *
	 * @return void
	 */
	private function set_label(): void {
		$this->label = match ( $this->slug ) {
			self::COURSE_GRANTED     => \__( 'After course access granted', 'power-course' ),
			self::COURSE_FINISHED    => \__( 'When course finished', 'power-course' ),
			self::COURSE_LAUNCHED    => \__( 'When course launched', 'power-course' ),
			self::CHAPTER_ENTERED    => \__( 'When lesson entered', 'power-course' ),
			self::CHAPTER_FINISHED   => \__( 'When lesson finished', 'power-course' ),
			self::ORDER_CREATED      => \__( 'When order created', 'power-course' ),
			self::CHAPTER_UNFINISHED => \__( 'When lesson unfinished', 'power-course' ),
			self::COURSE_REMOVED     => \__( 'When admin manually revokes course access', 'power-course' ),
			self::UPDATE_STUDENT     => \__( 'When student course duration updated', 'power-course' ),
			self::ACCESS_PASS_EXPIRING => \__( 'Before access pass expires', 'power-course' ),
			self::ASSIGNMENT_GRADED    => \__( 'When assignment graded', 'power-course' ),
			self::ASSIGNMENT_DUE_SOON  => \__( 'Before assignment due', 'power-course' ),
			default                  => \__( 'Invalid trigger timing', 'power-course' ),
		};
	}

	/**
	 * 驗證時機點 slug
	 *
	 * @param string $slug 時機點 slug
	 * @return void
	 */
	private function validate_slug( string $slug ): void {
		if ( ! in_array( $slug, self::$allowed_slugs, true ) ) {
			\J7\WpUtils\Classes\ErrorLog::info( 'Invalid slug', $slug );
			$this->slug = self::COURSE_GRANTED;
		}
	}
}
