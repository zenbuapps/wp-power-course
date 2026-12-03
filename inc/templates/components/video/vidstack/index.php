<?php

/**
 * Vidstack component 用 React 渲染，見 /js/src/App2.tsx
 * 可以撥放 youtube, vimeo, HLS (bunny) 影片
 *
 * @see https://www.vidstack.io
 */

use J7\PowerCourse\Bootstrap;
use J7\PowerCourse\Plugin;
use J7\PowerCourse\Resources\Chapter\Utils\Utils as ChapterUtils;
use J7\Powerhouse\Settings\Model\Settings as PowerhouseSettings;
use J7\PowerCourse\Resources\Settings\Model\Settings;
use J7\PowerCourse\Resources\ChapterProgress\Service\Service as ChapterProgressService;

$default_args = [
	'class'          => 'rounded-xl',
	'thumbnail_url'  => '',
	'hide_watermark' => false,
	'video_info'     => [
		'type' => 'youtube',
		'id'   => '',
		'meta' => [],
	],
	'next_post_url'  => '',
	'chapter_id'     => 0,
	'course_id'      => 0,
	'is_finished'    => false,
	'video_slot'     => 'chapter_video',
];

/**
 * @var array $args
 * @phpstan-ignore-next-line
 */
$args = wp_parse_args($args, $default_args);

/**
 * @var array{type: string, id: string, meta: ?array<string, mixed>} $video_info
 */
[
	'class'          => $class,
	'thumbnail_url'  => $thumbnail_url,
	'hide_watermark' => $hide_watermark,
	'video_info'     => $video_info,
	'next_post_url'  => $next_post_url,
	'chapter_id'     => $chapter_id,
	'course_id'      => $course_id,
	'is_finished'    => $is_finished,
	'video_slot'     => $video_slot,
] = $args;
/** @var string $next_post_url */
/** @var string $video_slot */

[
	'id'   => $video_id,
] = $video_info;

$bunny_cdn_hostname = PowerhouseSettings::instance()->bunny_cdn_hostname;

$src = match ($video_info['type']) {
	'youtube' => "youtube/{$video_id}",
	'vimeo' => "vimeo/{$video_id}",
	'bunny-stream-api' => "https://{$bunny_cdn_hostname}/{$video_id}/playlist.m3u8",
	default => '',
};

$is_missing_bunny_hostname = !$bunny_cdn_hostname && 'bunny-stream-api' === $video_info['type'];
if (!$video_id || !$src || $is_missing_bunny_hostname) {

	Plugin::load_template(
		'video/404',
		[
			// 缺影片 ID 優先提示「還沒選影片」；有選影片但站台 Bunny CDN Hostname 沒填才提示 Bunny 設定
			'reason'    => ( $video_id && $is_missing_bunny_hostname ) ? 'bunny_settings' : 'no_video',
			'course_id' => (int) $course_id,
		]
	);
	return;
}

$settings = Settings::instance();
$watermark_qty      = $hide_watermark ? '0' : (string) $settings->pc_watermark_qty;
$watermark_color    = $settings->pc_watermark_color;
$watermark_interval = $settings->pc_watermark_interval;
$watermark_text     = ChapterUtils::get_formatted_watermark_text();

$autoplay = 'no';
if (isset($_GET['autoplay'])) {
	if ('yes' === $_GET['autoplay']) {
		$autoplay = 'yes';
	}
}

if ($next_post_url) {
	$next_post_url = \add_query_arg('autoplay', 'yes', $next_post_url);
}

// 讀取字幕列表，根據 video_slot 動態決定 meta key.
/** @var int $chapter_id */
$subtitles_attr = '';
if ($chapter_id > 0) {
	$meta_key      = "pc_subtitles_{$video_slot}";
	$raw_subtitles = \get_post_meta($chapter_id, $meta_key, true);

	// v1.3 → v1.4+ 向下相容：trial_video_0 讀不到時 fallback 讀舊 pc_subtitles_trial_video.
	// （純讀，不做 migration；migration 由 Subtitle Service 在後台操作時觸發）.
	$is_empty_subtitles = ! \is_array($raw_subtitles) || empty($raw_subtitles);
	if ($is_empty_subtitles && 'trial_video_0' === $video_slot) {
		$raw_subtitles = \get_post_meta($chapter_id, 'pc_subtitles_trial_video', true);
	}

	if (\is_array($raw_subtitles) && ! empty($raw_subtitles)) {
		$subtitles_json = \wp_json_encode($raw_subtitles);
		if ($subtitles_json) {
			$subtitles_attr = \sprintf(' data-subtitles="%s"', \esc_attr($subtitles_json));
		}
	}
}

/** @var int $course_id */
/** @var bool $is_finished */
$is_finished_attr = $is_finished ? 'true' : 'false';

// 只有教室的章節影片（video_slot = chapter_video）且目前使用者可寫入進度時，前端才追蹤續播進度。
// 銷售頁的特色影片 / 試看影片會把商品 ID 當 chapter_id 傳入（用來讀字幕），不可被當成章節追蹤。
$track_progress_attr = ( 'chapter_video' === $video_slot && ChapterProgressService::can_track( \get_current_user_id(), (int) $chapter_id ) ) ? 'true' : 'false';

// 播放器由 React（App2）渲染，確定要輸出播放器才載入 bundle，前台其他頁面不載入
Bootstrap::frontend_enqueue_script();

printf(
	/*html*/
	'
<div class="pc-vidstack relative aspect-video %1$s !overflow-hidden"
	data-src="%2$s"
	data-thumbnail_url="%3$s"
	data-watermark_text="%4$s"
	data-watermark_qty="%5$s"
	data-watermark_color="%6$s"
	data-watermark_interval="%7$s"
	data-next_post_url="%8$s"
	data-autoplay="%9$s"
	data-chapter_id="%11$s"
	data-course_id="%12$s"
	data-is_finished="%13$s"
	data-video_type="%14$s"
	data-track_progress="%16$s"
	%10$s
>
	<div class="z-10 animate-pulse aspect-video bg-gray-200 text-gray-400 tracking-widest flex items-center justify-center %1$s">%15$s</div>
</div>
',
	$class,
	$src,
	$thumbnail_url,
	$watermark_text,
	$watermark_qty,
	$watermark_color,
	$watermark_interval,
	(string) $next_post_url,
	$autoplay,
	$subtitles_attr,
	(string) $chapter_id,
	(string) $course_id,
	$is_finished_attr,
	$video_info['type'],
	esc_html__('Loading video...', 'power-course'),
	$track_progress_attr,
);
