/**
 * 商品綁定頁測試
 *
 * 驗證商品綁定頁面正確渲染
 */

import { test, expect } from '@playwright/test'
import { navigateToAdmin, waitForTableLoaded } from '../helpers/admin-page'
import { setupApiFromBrowser } from '../helpers/api-client'

test.describe('商品綁定', () => {
	test.use({ storageState: '.auth/admin.json' })

	test('頁面正確渲染', async ({ page }) => {
		await navigateToAdmin(page, '/products')
		await waitForTableLoaded(page)
		await expect(page.locator('.ant-table')).toBeVisible()
	})

	test('表格標頭存在', async ({ page }) => {
		await navigateToAdmin(page, '/products')
		await waitForTableLoaded(page)
		await expect(page.locator('.ant-table-thead')).toBeVisible()
	})

	// Issue #442：批次操作改為勾選後才從底部浮出
	test('勾選商品後浮出批次列，綁定、修改到期日、解除綁定都能完成', async ({
		page,
		browser,
	}) => {
		const { api, dispose } = await setupApiFromBrowser(browser)
		const courseName = `E2E #442 課程 ${Date.now()}`
		const courseId = await api.createCourse(courseName)
		await api.updateCourse(courseId, { status: 'publish' })
		const product = await api.wcPost<{ id: number }>('products', {
			name: 'E2E #442 商品',
			type: 'simple',
			regular_price: '10',
			status: 'publish',
		})
		const productId = (product.data as { id: number }).id

		try {
			await navigateToAdmin(page, '/products')
			await waitForTableLoaded(page)
			const row = page.locator(`tr[data-row-key="${productId}"]`)
			await expect(row).toBeVisible()
			const bar = page.locator('.pc-floating-batch-bar')
			const modal = page.locator('.ant-modal-content:visible')
			await expect(bar).toHaveCount(0)

			const top = () =>
				page
					.locator('.ant-table-tbody tr.ant-table-row')
					.first()
					.evaluate((el) => el.getBoundingClientRect().top + window.scrollY)
			const before = await top()
			await row.locator('.ant-checkbox-input').click()
			await expect(bar).toContainText(/已選 1 筆|1 selected/)
			expect(await top()).toBe(before)

			const send = async (endpoint: string, click: () => Promise<void>) => {
				const request = page.waitForRequest((req) =>
					req.url().endsWith(`/products/${endpoint}`),
				)
				await click()
				const req = await request
				expect((await req.response())?.status()).toBe(200)
				await expect(modal).toHaveCount(0)
				return req.postData() ?? ''
			}
			const field = (body: string, name: string) =>
				body.split(`name="${name}"`)[1]?.split('\r\n')[2]

			// 綁定（固定天數）
			await bar.getByRole('button', { name: /綁定其他課程|Bind other/ }).click()
			await modal.locator('.ant-radio-button-wrapper').nth(1).click()
			await modal.locator('.ant-select-multiple').click()
			await page
				.locator('.ant-select-item-option', { hasText: courseName })
				.click()
			const bind = await send('bind-courses', () =>
				modal.getByRole('button', { name: /綁定其他課程|Bind other/ }).click(),
			)
			expect(field(bind, 'product_ids[]')).toBe(String(productId))
			expect(field(bind, 'course_ids[]')).toBe(String(courseId))
			expect(field(bind, 'limit_type')).toBe('fixed')
			expect(field(bind, 'limit_value')).toBe('1')
			expect(field(bind, 'limit_unit')).toBe('day')
			await expect(row).toContainText(courseName)

			// 修改到期日：重新開啟視窗時，觀看時長回到預設的「無限制」
			await bar.getByRole('button', { name: /修改到期日|Modify expire/ }).click()
			await expect(modal.locator('input[value="unlimited"]')).toBeChecked()
			await modal.locator('.ant-tag', { hasText: courseName }).click()
			const update = await send('update-bound-courses', () =>
				modal.getByRole('button', { name: /修改到期日|Modify expire/ }).click(),
			)
			expect(field(update, 'limit_type')).toBe('unlimited')
			// 等列表重抓完再做下一步（重抓途中的 invalidate 會被 Refine 略過）
			await expect(row).toContainText(/無限制|Unlimited/)

			// 解除綁定
			await bar.getByRole('button', { name: /解除綁定|Unbind/ }).click()
			await modal.locator('.ant-tag', { hasText: courseName }).click()
			await modal.getByRole('button', { name: /解除綁定|Unbind/ }).click()
			await send('unbind-courses', () =>
				page
					.locator('.ant-popconfirm')
					.getByRole('button', { name: /確\s*[認定]|Yes|OK/ })
					.click(),
			)
			await expect(row).not.toContainText(courseName)

			// 390 寬：按鈕完整在畫面內
			await page.setViewportSize({ width: 390, height: 844 })
			for (const button of await bar.locator('button').all()) {
				const box = await button.boundingBox()
				expect(box?.x ?? -1).toBeGreaterThanOrEqual(0)
				expect((box?.x ?? 0) + (box?.width ?? 999)).toBeLessThanOrEqual(390)
			}
			expect(
				await page.evaluate(() => document.documentElement.scrollWidth),
			).toBeLessThanOrEqual(390)

			await bar.getByRole('button', { name: /清除選取|Clear selection/ }).click()
			await expect(bar).toHaveCount(0)
		} finally {
			await api.deleteCourses([courseId, productId])
			await dispose()
		}
	})
})
