/**
 * 講師管理頁測試
 *
 * 驗證講師管理頁面正確渲染
 */

import { test, expect } from '@playwright/test'
import { navigateToAdmin, waitForTableLoaded } from '../helpers/admin-page'

test.describe('講師管理', () => {
	test.use({ storageState: '.auth/admin.json' })

	test('頁面正確渲染', async ({ page }) => {
		await navigateToAdmin(page, '/teachers')
		await waitForTableLoaded(page)
		await expect(page.locator('.ant-table')).toBeVisible()
	})

	test('新增講師按鈕存在', async ({ page }) => {
		await navigateToAdmin(page, '/teachers')
		await waitForTableLoaded(page)
		const addBtn = page.locator('.anticon-plus').first()
		await expect(addBtn).toBeVisible()
	})

	test('頁面無 console 錯誤', async ({ page }) => {
		const errors: string[] = []
		page.on('console', (msg) => {
			if (msg.type() === 'error') errors.push(msg.text())
		})
		await navigateToAdmin(page, '/teachers')
		await waitForTableLoaded(page)
		const critical = errors.filter(
			(e) => !e.includes('favicon') && !e.includes('404'),
		)
		expect(critical).toHaveLength(0)
	})

	// Issue #425：窄螢幕改為表格內水平捲動，表頭維持一行、欄寬不壓縮
	test('390 寬表頭不換行且頁面沒有水平捲軸', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 })
		await navigateToAdmin(page, '/teachers')
		await waitForTableLoaded(page)
		// 沒有資料列時欄位不會被壓縮，量不出差異，所以要等資料列出現
		const hasRow = await page
			.locator('.ant-table-tbody tr.ant-table-row')
			.first()
			.waitFor({ timeout: 30_000 })
			.then(() => true)
			.catch(() => false)
		test.skip(!hasRow, '沒有講師資料')
		const header = page
			.locator('.ant-table-thead th')
			.filter({ hasText: /負責課程數|Courses count/ })
			.first()
		const box = await header.boundingBox()
		expect(box?.width ?? 0).toBeGreaterThanOrEqual(120)
		expect(box?.height ?? 999).toBeLessThanOrEqual(45)
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(390)
	})
})
