/**
 * 章節管理測試
 *
 * 驗證在課程編輯頁的章節管理 Tab 內操作章節
 */

import { test, expect } from '@playwright/test'
import {
	navigateToAdmin,
	waitForFormLoaded,
	clickTab,
} from '../helpers/admin-page'
import { setupApiFromBrowser } from '../helpers/api-client'

test.describe('章節管理', () => {
	test.use({ storageState: '.auth/admin.json' })

	let courseId: number

	test.beforeAll(async ({ browser }) => {
		const { api, dispose } = await setupApiFromBrowser(browser)
		try {
			courseId = await api.createCourse('E2E 章節測試課程')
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

	test('章節管理 Tab 正確載入', async ({ page }) => {
		await navigateToAdmin(page, `/courses/edit/${courseId}`)
		await waitForFormLoaded(page)
		await clickTab(page, '章節管理')
		await expect(page.locator('.ant-tabs-tabpane-active')).toBeVisible()
	})

	test('新增章節按鈕存在', async ({ page }) => {
		await navigateToAdmin(page, `/courses/edit/${courseId}`)
		await waitForFormLoaded(page)
		await clickTab(page, '章節管理')
		const tabContent = page.locator('.ant-tabs-tabpane-active')
		const addBtn = tabContent.locator('.ant-btn').first()
		await expect(addBtn).toBeVisible()
	})

	// Issue #426：批次刪除改為勾選後才浮出的批次列
	test('勾選章節後浮出批次列，確認刪除後消失', async ({ page, browser }) => {
		const { api, dispose } = await setupApiFromBrowser(browser)
		try {
			await api.pcPostForm('chapters', {
				qty: 3,
				parent_course_id: courseId,
			})
		} finally {
			await dispose()
		}

		await navigateToAdmin(page, `/courses/edit/${courseId}`)
		await waitForFormLoaded(page)
		await clickTab(page, '章節管理')

		const rows = page.locator('.pc-chapter-row')
		const bar = page.locator('.pc-floating-batch-bar')
		await expect(rows).toHaveCount(3)
		await expect(bar).toHaveCount(0)
		await expect(page.getByRole('button', { name: /批次刪除/ })).toHaveCount(0)
		await page.setViewportSize({ width: 390, height: 844 })
		await expect
			.poll(() => page.evaluate(() => document.documentElement.scrollWidth))
			.toBeLessThanOrEqual(390)
		await page.setViewportSize({ width: 1440, height: 900 })

		const top = async () => Math.round((await rows.first().boundingBox())?.y ?? -1)
		const before = await top()
		await rows.first().locator('.ant-checkbox-wrapper').click()
		await expect(bar).toContainText(/已選 1 筆|1 selected/)
		expect(await top()).toBe(before)

		// 批次列在 body 底下，切到其他頁籤時要收起，切回來保留勾選
		await clickTab(page, '課程描述')
		await expect(bar).toHaveCount(0)
		await clickTab(page, '章節管理')
		await expect(bar).toBeVisible()

		await bar.getByRole('button', { name: /清除選取/ }).click()
		await expect(bar).toHaveCount(0)

		await rows.first().locator('.ant-checkbox-wrapper').click()
		await bar.getByRole('button', { name: /批次刪除/ }).click()
		await page
			.locator('.ant-popconfirm')
			.getByRole('button', { name: /確\s*[認定]/ })
			.click()
		await expect(rows).toHaveCount(2)
		await expect(bar).toHaveCount(0)
	})
})
