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

	// Issue #438：還沒成功讀到 AI 權限前，不能把預設的「停用」存回去
	test.describe('AI 權限讀取中與讀取失敗', () => {
		const ENDPOINT = /power-course\/mcp\/settings/
		const SAVED = {
			enabled: true,
			enabled_categories: ['course'],
			rate_limit: 60,
			allow_update: true,
			allow_delete: false,
		}
		const ok = (data: unknown) => ({ json: { data, message: 'ok' } })
		const fail = { status: 500, json: { code: 'error', message: '讀取失敗' } }

		test('讀到之前不能操作與儲存，失敗可重新讀取，背景失敗保留原值', async ({
			page,
		}) => {
			// antd 的載入圖示淡出後可能仍留在 DOM，名稱會變成「loading 儲 存」，故不限定開頭
			const save = page.getByRole('button', { name: /(儲\s*存|Save)$/ })
			const pane = page.locator('.ant-tabs-tabpane-active')
			const switches = pane.locator('.ant-switch')
			const alert = pane.locator('.ant-alert-error')
			const reload = alert.getByRole('button', { name: /重新讀取|Load again/ })

			let loadFails = true
			let release = () => {}
			let gate = new Promise<void>((resolve) => (release = resolve))
			const posts: Record<string, unknown>[] = []
			await page.route(ENDPOINT, async (route) => {
				if (route.request().method() === 'POST') {
					posts.push(route.request().postDataJSON())
					await route.fulfill(ok(posts.at(-1)))
					return
				}
				await gate
				await route.fulfill(loadFails ? fail : ok(SAVED))
			})

			// 讀取中
			await navigateToAdmin(page, '/settings?tab=ai')
			await expect(pane.locator('.ant-spin')).toBeVisible()
			await expect(switches).toHaveCount(0)
			await expect(save).toBeDisabled()

			// 讀取失敗
			release()
			await expect(alert).toContainText(
				/AI 權限讀取失敗|Failed to load AI permissions/,
			)
			await expect(switches).toHaveCount(0)
			await expect(save).toBeDisabled()
			await expect(page.locator('.ant-notification-notice')).toHaveCount(0)

			// 重新讀取：進行中一樣不能儲存，成功後顯示伺服器上的值
			gate = new Promise<void>((resolve) => (release = resolve))
			loadFails = false
			await reload.click()
			await expect(switches).toHaveCount(0)
			await expect(save).toBeDisabled()
			release()
			await expect(switches.nth(0)).toBeChecked()
			await expect(switches.nth(1)).not.toBeChecked()
			await expect(alert).toHaveCount(0)
			await expect(save).toBeDisabled()
			expect(posts).toHaveLength(0)

			// 儲存成功、但之後的背景重新讀取失敗：保留剛存好的值
			loadFails = true
			await switches.nth(1).click()
			await save.click()
			await expect(alert).toBeVisible()
			expect(posts).toEqual([{ ...SAVED, allow_delete: true }])
			await expect(switches.nth(0)).toBeChecked()
			await expect(switches.nth(1)).toBeChecked()
			await expect(save).toBeDisabled()

			await expect(save).not.toHaveClass(/ant-btn-loading/)

			// 失敗後仍可修改，送出的是畫面上的值，不是預設值
			await switches.nth(0).click()
			await save.click()
			await expect.poll(() => posts.length).toBe(2)
			expect(posts[1]).toEqual({
				...SAVED,
				allow_update: false,
				allow_delete: true,
			})
		})

		test('AI 權限讀取失敗時，其他頁籤照常儲存', async ({ page }) => {
			const save = page.getByRole('button', { name: /^(儲\s*存|Save)$/ })
			const mcpPosts: string[] = []
			await page.route(ENDPOINT, async (route) => {
				if (route.request().method() === 'POST') {
					mcpPosts.push(route.request().url())
				}
				await route.abort()
			})
			await navigateToAdmin(page, '/settings?tab=ai')
			await expect(
				page.locator('.ant-tabs-tabpane-active .ant-alert-error'),
			).toBeVisible()

			for (const name of ['一般設定', '外觀設定', '自動授予']) {
				await clickTab(page, name)
				await expect(save).toBeEnabled()
				const response = page.waitForResponse(
					(res) =>
						/power-course\/settings/.test(res.url()) &&
						res.request().method() === 'POST',
				)
				const reloaded = page.waitForEvent('load')
				await save.click()
				expect((await response).status()).toBe(200)
				await reloaded
				await waitForFormLoaded(page)
				await expect(page.getByRole('tab', { name })).toHaveAttribute(
					'aria-selected',
					'true',
				)
			}
			expect(mcpPosts).toHaveLength(0)
		})
	})
})
