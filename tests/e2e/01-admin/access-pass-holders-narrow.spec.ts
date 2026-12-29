/**
 * 通行證「持有學員」窄螢幕版面（Issue #439）
 */
import { test, expect } from '@playwright/test'

import { clickTab, navigateToAdmin } from '../helpers/admin-page'
import { setupApiFromBrowser, type ApiClient } from '../helpers/api-client'

let api: ApiClient
let dispose: () => Promise<void>
let passId: number
let userId: number

test.describe('通行證持有學員窄螢幕版面（Issue #439）', () => {
	test.beforeAll(async ({ browser }) => {
		const setup = await setupApiFromBrowser(browser)
		api = setup.api
		dispose = setup.dispose
		userId = await api.ensureUserViaPowerhouse(
			'e2e_holder_439',
			'e2e.pass.holder.with.long.name.439@test.local',
			'e2eHolder439!Pass',
			['customer'],
			'持有學員',
		)
		const resp = await api.pcPost<{ data: { id: number } }>('access-passes', {
			name: 'E2E #439 通行證',
			scope_type: 'all',
			limit_type: 'unlimited',
		})
		passId = Number(resp.data.data.id)
		await api.pcPost(`access-passes/${passId}/grant`, { user_ids: [userId] })
	})

	test.afterAll(async () => {
		await api.pcDelete(`access-passes/${passId}`)
		await api.deleteUserViaPowerhouse(userId)
		await dispose()
	})

	test('390 寬：表格在卡片內橫捲，按得到「撤銷」', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 844 })
		await navigateToAdmin(page, `/access-passes/edit/${passId}`)
		await clickTab(page, '持有學員')
		const pane = page.locator('.ant-tabs-tabpane-active')
		const row = pane.locator('tr.ant-table-row').first()
		await expect(row).toBeVisible()

		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(390)
		const table = await pane.locator('.ant-table-container').boundingBox()
		const card = await page
			.locator('.ant-card', { has: pane })
			.last()
			.boundingBox()
		expect((table?.x ?? 0) + (table?.width ?? 999)).toBeLessThanOrEqual(
			(card?.x ?? 0) + (card?.width ?? 0),
		)
		expect(
			(await pane.locator('.ant-table-thead').boundingBox())?.height ?? 99,
		).toBeLessThanOrEqual(45)

		await row.getByRole('button', { name: /撤\s*銷|Revoke/ }).click()
		await page
			.locator('.ant-popconfirm')
			.getByRole('button', { name: /確定撤銷|Confirm revoke/ })
			.click()
		await expect(pane.locator('tr.ant-table-row')).toHaveCount(0)
	})
})
