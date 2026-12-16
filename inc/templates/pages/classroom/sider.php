<?php
/**
 * Sidebar for classroom
 */

use J7\PowerCourse\Plugin;
use J7\PowerCourse\FrontEnd\MyAccount;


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

// 側欄高度與「返回我的課程」列（Issue #306）
// - 側欄高度改用 100dvh 並以 max-height 封頂（不支援的瀏覽器退回 100vh / 100%）：
// 手機瀏覽器工具列展開時 100vh 會比可視區高，
// 舊版以 absolute bottom-0 定位的返回列會落到可視區外而被裁切
// - 返回列改為 flex 版面的最後一列（不再 absolute），章節清單 min-height:0 才能在剩餘空間內獨立捲動
// - 桌機（lg 以上）側欄 top 維持 auto，有 admin bar 時從 admin bar 下方開始，所以高度要扣掉 admin bar，
// 否則返回列會超出可視區；手機抽屜是 fixed top:0，維持完整 100dvh
// - 返回列底部保留 safe-area，避免被 iOS 底部手勢列蓋住
// 這些樣式刻意寫在這裡而不是加 Tailwind class：class 由 Powerhouse 的 CSS 提供，新 class 需要 Powerhouse 重建
?>
<style>
	#pc-sider {
		height: 100vh;
		height: 100dvh;
		max-height: 100%;
		max-height: 100dvh;
	}
	@media (min-width: 1024px) {
		#pc-sider {
			height: calc(100dvh - var(--wp-admin--admin-bar--height, 0px));
			max-height: calc(100dvh - var(--wp-admin--admin-bar--height, 0px));
		}
	}
	#pc-sider__main > #pc-sider__main-chapters {
		min-height: 0;
	}
	#pc-sider__back {
		flex: none;
		padding-bottom: calc(1rem + env(safe-area-inset-bottom, 0px));
	}
</style>
<?php
printf(
	/*html*/'
	<div class="pc-drawer lg:pc-drawer-open h-0">
		<input id="pc-classroom-drawer" type="checkbox" class="pc-drawer-toggle" />
		<div class="pc-drawer-side z-40">
			<div id="pc-sider" class="w-4/5 px-2 max-w-[25rem] lg:w-[25rem] h-screen bg-base-100 z-40"
				style="border-right: 1px solid var(--fallback-bc,oklch(var(--bc)/.1));position:fixed;left:0px">
				<div id="pc-sider__main" class="h-full flex flex-col [&_.pc-sider-chapters]:flex-1">
					%1$s
					<div id="pc-sider__back" class="py-4 pl-9 w-full bg-base-100">
						<a
							href="%2$s"
							class="hover:opacity-75 transition duration-300 flex gap-4 items-center"
						>
							<img class="size-6" src="%3$s" loading="lazy" decoding="async" />
							<span class="text-gray-400 font-light">
									%4$s
							</span>
						</a>
					</div>
				</div>
			</div>
			<label for="pc-classroom-drawer" aria-label="%5$s" class="pc-drawer-overlay w-full h-full"></label>
		</div>
	</div>
',
	Plugin::load_template(
		'classroom/chapters',
		[
			'product' => $product,
		],
		false
		),
	esc_url( \wc_get_account_endpoint_url( MyAccount::COURSES_ENDPOINT ) ),
	esc_url( Plugin::$url . '/inc/assets/images/back.svg' ),
	esc_html__( 'Back to My Courses', 'power-course' ),
	esc_attr__( 'Close sidebar', 'power-course' )
);
