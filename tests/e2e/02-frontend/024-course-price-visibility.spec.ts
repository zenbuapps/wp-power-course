/**
 * 測試目標：逐課「前台顯示金額」開關（Issue #268）
 * 對應原始碼：Utils/Course::is_price_visible()、FrontEnd/PriceVisibility.php、
 *             inc/templates/components/{price,card}、pages/course-product/body.php
 *
 * 流程：後台價格分頁關閉開關並儲存 → 銷售頁 / 課程列表 / 手機 CTA / 商店頁都沒有金額
 *       → 仍可下單，結帳頁金額正確
 */

import { test, expect, type Page } from '@playwright/test'
import { setupApiFromBrowser } from '../helpers/api-client'
import { clickTab, navigateToAdmin, waitForFormLoaded } from '../helpers/admin-page'
import { completeCheckout } from '../helpers/wc-checkout'

/** 不會與 ID、時間等其他數字撞到的金額 */
const COURSE_PRICE = '7391'
const COURSE_SALE_PRICE = '4952' // 7391 → 4952，自動折數為 67 折
const BUNDLE_PRICE = '6283'
const BUNDLE_SALE_PRICE = '3157' // 約 50%，方案卡片沒有自動折數
// 前後不得是數字或小數點，避免撞到 SVG 路徑（例如 14.4952）
const AMOUNT = /(?<![\d.])(7,?391|4,?952|6,?283|3,?157)(?!\d)/
/** 店家自填的方案標籤，內容像折數也必須保留 */
const BUNDLE_LABEL = '早鳥 8 折'
/** 折數標籤（countdown/sales 模板），以樣式 class 定位才不受語系影響 */
const DISCOUNT_BADGE = '.bg-red-100.text-red-500'

const switchOf = (page: Page) =>
	page
		.locator('.ant-form-item')
		.filter({ hasText: '前台顯示金額' })
		.locator('button[role="switch"]')

test.describe('逐課「前台顯示金額」開關', () => {
	test.use({ storageState: '.auth/admin.json' })
	test.describe.configure({ mode: 'serial', timeout: 240_000 })

	let courseId: number
	let bundleId: number
	let courseUrl: string

	test.beforeAll(async ({ browser }) => {
		test.setTimeout(240_000)
		const { api, dispose } = await setupApiFromBrowser(browser)
		try {
			courseId = await api.createCourse('E2E 隱藏金額課程')
			await api.updateCourse(courseId, {
				type: 'simple',
				regular_price: COURSE_PRICE,
				sale_price: COURSE_SALE_PRICE,
				enable_mobile_fixed_cta: 'yes',
			})
			courseUrl = await api.getCourseUrl(courseId)
			const resp = await api.pcPostForm('bundle_products', {
				name: 'E2E 隱藏金額方案',
				type: 'simple',
				bundle_type: 'single_course',
				status: 'publish',
				regular_price: BUNDLE_PRICE,
				sale_price: BUNDLE_SALE_PRICE,
				bundle_type_label: BUNDLE_LABEL,
				link_course_ids: [courseId],
			})
			bundleId = Number((resp.data as { data?: { id?: string } })?.data?.id)
			expect(bundleId).toBeGreaterThan(0)
		} finally {
			await dispose()
		}
	})

	test.afterAll(async ({ browser }) => {
		const { api, dispose } = await setupApiFromBrowser(browser)
		try {
			await api.deleteCourses([courseId])
		} finally {
			await dispose()
		}
	})

	/** 讀公開的課程列表端點（與 [pc_courses] 同一張卡片） */
	const listCardHtml = async (page: Page): Promise<string> => {
		const resp = await page.request.get(
			`/wp-json/power-course/courses-shortcode-page?include=${courseId}`,
		)
		const { data } = (await resp.json()) as {
			data: { html: string; total: number }
		}
		expect(data.total).toBe(1)
		return data.html
	}

	test('未設定時照常顯示金額', async ({ page }) => {
		await page.goto(courseUrl, { waitUntil: 'domcontentloaded' })
		await expect(page.locator('#course-pricing')).toContainText('7,391')
		await expect(page.locator('#course-pricing')).toContainText('6,283')
		await expect(page.locator(DISCOUNT_BADGE)).toHaveCount(1)
		await expect(page.locator(DISCOUNT_BADGE)).toContainText('67')
		await expect(page.locator('#course-pricing')).toContainText(BUNDLE_LABEL)
		expect(await listCardHtml(page)).toContain('7,391')
	})

	test('後台價格分頁關閉開關並儲存，重新整理後仍為關閉', async ({ page }) => {
		await navigateToAdmin(page, `/courses/edit/${courseId}`)
		await waitForFormLoaded(page)
		await clickTab(page, '課程定價')

		await expect(switchOf(page)).toHaveClass(/ant-switch-checked/)
		await switchOf(page).click()
		await expect(switchOf(page)).not.toHaveClass(/ant-switch-checked/)
		// 等儲存 API 真的成功再重新整理
		const saved = page.waitForResponse(
			(res) =>
				res.request().method() === 'POST' &&
				res.url().includes(`/power-course/courses/${courseId}`),
		)
		await page
			.getByRole('button', { name: /^儲\s?存$/ })
			.first()
			.click()
		expect((await saved).status()).toBe(200)

		await page.reload()
		await waitForFormLoaded(page)
		await clickTab(page, '課程定價')
		await expect(switchOf(page)).not.toHaveClass(/ant-switch-checked/)
	})

	test('關閉後銷售頁與手機 CTA 沒有金額，報名按鈕仍在', async ({ page }) => {
		for (const width of [1440, 768, 390]) {
			await page.setViewportSize({ width, height: 900 })
			await page.goto(courseUrl, { waitUntil: 'domcontentloaded' })

			// 整頁原始碼（含 JSON-LD）都不得出現金額
			expect(await page.content(), `${width}px`).not.toMatch(AMOUNT)
			await expect(page.locator('.pc-price-html')).toHaveCount(0)
			// 自動算出的折數一併隱藏，店家自填的方案標籤保留
			await expect(page.locator(DISCOUNT_BADGE)).toHaveCount(0)
			await expect(page.locator('#course-pricing')).toContainText(BUNDLE_LABEL)
			await expect(
				page.locator(`#course-pricing a[href*="add-to-cart=${courseId}"]`),
			).toBeVisible()
			await expect(
				page.locator(`#course-pricing a[href*="add-to-cart=${bundleId}"]`),
			).toBeVisible()

			const mobileCta = page.locator('.pc-mobile-cta--no-price')
			if (width < 810) {
				await expect(mobileCta.locator('a')).toBeVisible()
			} else {
				await expect(mobileCta).toBeHidden()
			}
		}
	})

	test('關閉後課程列表與商店頁沒有金額', async ({ page }) => {
		const html = await listCardHtml(page)
		expect(html).not.toMatch(AMOUNT)
		expect(html).not.toContain('pc-course-card__price')
		expect(html).toContain('pc-course-card--no-price')

		await page.goto(`/?s=${encodeURIComponent('E2E 隱藏金額課程')}&post_type=product`, {
			waitUntil: 'domcontentloaded',
		})
		expect(await page.content()).not.toMatch(AMOUNT)
	})

	test('關閉後仍可完成下單，訂單金額正確', async ({ page }) => {
		await completeCheckout(page, courseId)
		await expect(page).toHaveURL(/order-received/)
		await expect(page.locator('body')).toContainText('4,952')
	})
})
