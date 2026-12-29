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

	// Issue #440：章節編輯面板的標題、網址欄位與底部操作列
	for (const width of [1440, 1280, 768, 390]) {
		test(`章節編輯面板 ${width} 寬版面`, async ({ page, browser }) => {
			const { api, dispose } = await setupApiFromBrowser(browser)
			const { courseId: id } = await api
				.createCourseWithChapters('E2E #440 課程', '100', [
					{
						name: '從零開始建立你的第一個作品集網站並完成部署上線與網域設定的完整流程',
						slug: 'e2e-440-chapter',
					},
				])
				.finally(dispose)

			try {
				await page.setViewportSize({ width, height: 900 })
				await navigateToAdmin(page, `/courses/edit/${id}`)
				await waitForFormLoaded(page)
				await clickTab(page, '章節管理')
				await page.locator('.pc-chapter-row').getByText(/從零開始/).click()

				const panel = page.locator('.pc-sortable-chapters .ant-page-header')
				const hint = panel.locator('.pc-chapter-save-hint')
				await expect(hint).toBeVisible()
				const rect = async (locator: ReturnType<typeof panel.locator>) => {
					const box = await locator.boundingBox()
					if (!box) throw new Error('元素不可見')
					return { ...box, right: box.x + box.width, mid: box.y + box.height / 2 }
				}
				const panelRect = await rect(panel)

				const title = panel.locator(
					'.ant-page-header-heading-title .ant-typography-ellipsis',
				)
				expect(
					await title.evaluate(
						(el) =>
							el.scrollWidth > el.clientWidth &&
							getComputedStyle(el).textOverflow === 'ellipsis',
					),
				).toBe(true)
				expect(
					(await rect(panel.locator('.ant-page-header-heading-title'))).right,
				).toBeLessThanOrEqual(panelRect.right)

				const actions = panel.locator('.ant-card-actions', {
					has: page.locator('.pc-chapter-save-hint'),
				})
				const toggle = await rect(actions.locator('.ant-switch'))
				const save = await rect(actions.locator('button.ant-btn-primary'))
				expect(Math.abs(toggle.mid - save.mid)).toBeLessThanOrEqual(2)
				expect(panelRect.right - save.right).toBeLessThanOrEqual(32)
				const hintRect = await rect(hint)
				expect(hintRect.height).toBeLessThanOrEqual(24)
				if (width === 768) {
					expect(Math.abs(hintRect.mid - save.mid)).toBeLessThanOrEqual(2)
				}

				const slug = panel.locator('.pc-slug-input')
				if (width === 390) {
					expect(
						(await rect(slug.locator('input'))).width,
					).toBeGreaterThanOrEqual(180)
					// 網域較長或子章節（網址含上層代稱）時，前綴要換行而不是超出面板
					const prefix = slug.locator('.ant-typography')
					await prefix.evaluate((el) => {
						if (el.firstChild) {
							el.firstChild.nodeValue =
								'https://a-rather-long-domain.example.com/classroom/parent-chapter/'
						}
					})
					expect((await rect(prefix)).right).toBeLessThanOrEqual(
						panelRect.right,
					)
				}
				expect(
					(await rect(slug.locator('.ant-input-group-addon').last())).right,
				).toBeLessThanOrEqual(panelRect.right)

				// 功能不變：切換發布狀態後儲存，重新整理仍保留
				const publish = actions.locator('.ant-switch')
				const wasPublished = await publish.isChecked()
				await publish.click()
				const saved = page.waitForResponse(
					(res) =>
						/\/chapters\/\d+/.test(res.url()) &&
						res.request().method() === 'POST',
				)
				await actions.locator('button.ant-btn-primary').click()
				expect((await saved).status()).toBe(200)
				await page.reload()
				await waitForFormLoaded(page)
				await clickTab(page, '章節管理')
				await page.locator('.pc-chapter-row').getByText(/從零開始/).click()
				await expect(publish).toBeChecked({ checked: !wasPublished })
				await expect(
					actions.getByRole('link', { name: /預\s*覽|Preview/ }),
				).toHaveAttribute('href', /^http/)
			} finally {
				const cleanup = await setupApiFromBrowser(browser)
				await cleanup.api.deleteCourses([id]).finally(cleanup.dispose)
			}
		})
	}
})
