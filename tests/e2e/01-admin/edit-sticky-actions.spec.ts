/**
 * 編輯頁黏著儲存列與頁籤（#343）
 *
 * 課程編輯頁捲動後：
 * - 底部儲存列仍在可視範圍（Powerhouse `.sticky-card-actions`）
 * - 頁籤列仍在可視範圍，且沒有被窄螢幕的選單列（MobileHeader）蓋住
 * - 表示發布狀態的元件只有一個
 */

import { test, expect, type Page } from '@playwright/test'
import { navigateToAdmin, waitForFormLoaded } from '../helpers/admin-page'
import { setupApiFromBrowser } from '../helpers/api-client'

/** 等載入遮罩（antd Spin）消失，否則 elementFromPoint 會點到遮罩 */
async function waitForSpinGone(page: Page) {
	await page.waitForFunction(
		() => document.querySelectorAll('.ant-spin-spinning').length === 0,
		null,
		{ timeout: 60_000 },
	)
}

/** 量測儲存鈕與頁籤列的位置，以及頁籤中心點是否真的點得到（沒被其他元素蓋住） */
async function measure(page: Page) {
	return page.evaluate(() => {
		const save = [
			...document.querySelectorAll<HTMLElement>('.ant-card-actions button'),
		].find((b) => /儲\s?存|Save/.test(b.textContent || ''))
		const tab = document.querySelector<HTMLElement>(
			'.sticky-tabs-nav .ant-tabs-nav .ant-tabs-tab-active',
		)
		const saveRect = save?.getBoundingClientRect()
		const tabRect = tab?.getBoundingClientRect()
		const hit = tabRect
			? document.elementFromPoint(
					tabRect.left + tabRect.width / 2,
					tabRect.top + tabRect.height / 2,
				)
			: null
		return {
			innerHeight: window.innerHeight,
			saveTop: saveRect?.top ?? null,
			saveBottom: saveRect?.bottom ?? null,
			tabTop: tabRect?.top ?? null,
			tabReachable: !!(hit && tab && tab.contains(hit)),
			statusSwitches: document.querySelectorAll('.ant-card-actions .ant-switch')
				.length,
		}
	})
}

test.describe('編輯頁黏著儲存列與頁籤 #343', () => {
	test.use({ storageState: '.auth/admin.json' })

	let courseId: number

	test.beforeAll(async ({ browser }) => {
		const { api, dispose } = await setupApiFromBrowser(browser)
		try {
			courseId = await api.createCourse('E2E 黏著儲存列測試課程')
		} finally {
			await dispose()
		}
	})

	test.afterAll(async ({ browser }) => {
		if (!courseId) return
		const { api, dispose } = await setupApiFromBrowser(browser)
		try {
			await api.deleteCourses([courseId])
		} finally {
			await dispose()
		}
	})

	for (const viewport of [
		{ width: 1440, height: 900 },
		{ width: 768, height: 1024 },
		{ width: 390, height: 844 },
	]) {
		test(`課程編輯頁 ${viewport.width}px：捲動後儲存列與頁籤仍可見`, async ({
			page,
		}) => {
			await page.setViewportSize(viewport)
			await navigateToAdmin(page, `/courses/edit/${courseId}`)
			await waitForFormLoaded(page)
			await waitForSpinGone(page)

			const before = await measure(page)
			expect(before.saveTop).not.toBeNull()
			// 一進頁面就看得到儲存
			expect(before.saveTop as number).toBeGreaterThanOrEqual(0)
			expect(before.saveBottom as number).toBeLessThanOrEqual(
				before.innerHeight,
			)
			// 發布狀態只有一個元件
			expect(before.statusSwitches).toBe(1)

			const scrolled = await page.evaluate(() => {
				const max =
					document.documentElement.scrollHeight - window.innerHeight
				window.scrollTo(0, Math.min(1000, Math.max(max, 0)))
				return window.scrollY
			})
			test.skip(scrolled < 200, '頁面不夠長，無法驗證捲動後的黏著')
			await page.waitForTimeout(300)
			await waitForSpinGone(page)

			const after = await measure(page)
			expect(after.saveTop as number).toBeGreaterThanOrEqual(0)
			expect(after.saveBottom as number).toBeLessThanOrEqual(after.innerHeight)
			expect(after.tabTop as number).toBeGreaterThanOrEqual(0)
			expect(after.tabTop as number).toBeLessThan(after.innerHeight)
			// 頁籤沒有被窄螢幕的選單列或 WP 頂列蓋住
			expect(after.tabReachable).toBe(true)
		})
	}
})
