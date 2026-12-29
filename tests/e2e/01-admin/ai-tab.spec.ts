/**
 * AI 設定 Tab E2E 測試（Issue #217）
 *
 * 驗證：
 *  - AI Tab 出現在設定頁第 5 個位置
 *  - 內含「允許修改」「允許刪除」兩個 Switch，預設關閉
 *  - 教學連結指向 mcp.zh-TW.md
 */

import { test, expect } from '@playwright/test'
import {
	navigateToAdmin,
	waitForFormLoaded,
	clickTab,
} from '../helpers/admin-page'

test.describe('AI 設定 Tab（Issue #217）', () => {
	test.use({ storageState: '.auth/admin.json' })

	test('AI Tab 可被點擊並顯示對應 pane', async ({ page }) => {
		await navigateToAdmin(page, '/settings')
		await waitForFormLoaded(page)

		await clickTab(page, 'AI')

		const activePane = page.locator('.ant-tabs-tabpane-active')
		await expect(activePane).toBeVisible()
		// pane 中應出現「MCP 權限控制」標題
		await expect(
			activePane.getByText(/MCP 權限控制|MCP permission control/),
		).toBeVisible()
	})

	test('AI Tab 顯示兩個 Switch 預設皆為關閉', async ({ page }) => {
		await navigateToAdmin(page, '/settings')
		await waitForFormLoaded(page)

		await clickTab(page, 'AI')

		const activePane = page.locator('.ant-tabs-tabpane-active')
		const switches = activePane.locator('.ant-switch')
		await expect(switches).toHaveCount(2)

		// 預設兩個 Switch 都未啟用（無 ant-switch-checked class）
		await expect(switches.nth(0)).not.toHaveClass(/ant-switch-checked/)
		await expect(switches.nth(1)).not.toHaveClass(/ant-switch-checked/)
	})

	test('教學連結指向 mcp.zh-TW.md', async ({ page }) => {
		await navigateToAdmin(page, '/settings')
		await waitForFormLoaded(page)

		await clickTab(page, 'AI')

		const link = page
			.locator('.ant-tabs-tabpane-active')
			.getByRole('link', { name: /How to use MCP|如何使用 MCP/ })
		await expect(link).toBeVisible()
		await expect(link).toHaveAttribute('href', /mcp\.zh-TW\.md/)
		await expect(link).toHaveAttribute('target', '_blank')
	})

	// Issue #438：頁首唯一一顆儲存要能存 AI 權限，且與其他頁籤互不影響
	test('只有一顆儲存、存得進 AI 權限、儲存後停在原頁籤', async ({ page }) => {
		const save = page.getByRole('button', { name: /^(儲\s*存|Save)$/ })
		const pane = page.locator('.ant-tabs-tabpane-active')
		const switches = pane.locator('.ant-switch')
		const saveAndWait = async (endpoint: RegExp) => {
			const response = page.waitForResponse(
				(res) =>
					endpoint.test(res.url()) && res.request().method() === 'POST',
			)
			await save.click()
			expect((await response).status()).toBe(200)
		}

		await navigateToAdmin(page, '/settings')
		await waitForFormLoaded(page)
		await clickTab(page, 'AI')
		await expect(switches).toHaveCount(2)
		await expect(save).toHaveCount(1)
		await expect(save).toBeDisabled()

		await switches.nth(0).click()
		await expect(pane.getByText(/有未儲存的變更|Unsaved changes/)).toBeVisible()
		await saveAndWait(/power-course\/mcp\/settings/)
		await expect(save).toBeDisabled()

		try {
			await page.reload()
			await expect(page.getByRole('tab', { name: 'AI' })).toHaveAttribute(
				'aria-selected',
				'true',
			)
			await expect(switches.nth(0)).toBeChecked()
			await expect(switches.nth(1)).not.toBeChecked()

			// 其他頁籤：不送 AI 權限的請求，儲存後停在原頁籤
			await clickTab(page, '外觀設定')
			const mcpPosts: string[] = []
			page.on('request', (req) => {
				if (req.method() === 'POST' && /mcp\/settings/.test(req.url())) {
					mcpPosts.push(req.url())
				}
			})
			const reloaded = page.waitForEvent('load')
			await saveAndWait(/power-course\/settings/)
			await reloaded
			await expect(page.getByRole('tab', { name: '外觀設定' })).toHaveAttribute(
				'aria-selected',
				'true',
			)
			expect(mcpPosts).toHaveLength(0)
		} finally {
			// 還原成預設的停用
			await clickTab(page, 'AI')
			await expect(switches.nth(0)).toBeChecked()
			await switches.nth(0).click()
			await saveAndWait(/power-course\/mcp\/settings/)
		}
		await page.reload()
		await expect(switches.nth(0)).not.toBeChecked()
	})
})
