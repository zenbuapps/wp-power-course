/**
 * MCP Token、課程公告、課程通行證列表（Issue #463 #488 #493 #494）
 */
import { test, expect, type Locator, type Page } from '@playwright/test'

import { clickTab, navigateToAdmin } from '../helpers/admin-page'
import { setupApiFromBrowser, type ApiClient } from '../helpers/api-client'

test.setTimeout(180_000)

const STAMP = String(Date.now()).slice(-7)
const TOKEN = `TEST-${STAMP}`
const PASS = `E2E 通行證 ${STAMP}`
const OLD_COURSE = `E2E #488 最早的課程 ${STAMP}`
/** 選單一次載入 20 門，墊到舊課程一定排在後面 */
const FILLER_COUNT = 20
const DELETED_COURSE_ID = 99999999

let api: ApiClient
let dispose: () => Promise<void>
let courseIds: number[] = []
let passId: number
let announcementId: number

type TPass = { course_ids: (string | number)[] }

const rowOf = (scope: Page | Locator, text: string) =>
	scope.locator('.ant-table-row').filter({ hasText: text }).first()

const openTokens = async (page: Page, width: number): Promise<Locator> => {
	await page.setViewportSize({ width, height: 900 })
	await navigateToAdmin(page, '/settings')
	await page.getByRole('tab', { name: 'AI' }).click()
	const row = rowOf(page, TOKEN)
	await expect(row).toBeVisible()
	return row
}

const openAnnouncements = async (page: Page): Promise<Locator> => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await navigateToAdmin(page, `/courses/edit/${courseIds[0]}`)
	await clickTab(page, '課程公告')
	return page.locator('.ant-tabs-tabpane-active').first()
}

const openMenu = async (page: Page, row: Locator): Promise<Locator> => {
	await row.getByRole('button', { name: '更多操作' }).click()
	return page.locator('.ant-dropdown:visible')
}

const modal = (page: Page) => page.locator('.ant-modal-confirm:visible')

test.describe('Token、公告、通行證列表', () => {
	test.beforeAll(async ({ browser }) => {
		const setup = await setupApiFromBrowser(browser)
		api = setup.api
		dispose = setup.dispose
		courseIds.push(await api.createCourse(OLD_COURSE))
		for (let index = 0; index < FILLER_COUNT; index++) {
			courseIds.push(await api.createCourse(`E2E #488 填充 ${index}`))
		}
		const announcement = await api.pcPostForm<{ data: { id: number } }>(
			'announcements',
			{
				post_title: `公告 ${STAMP}`,
				post_status: 'publish',
				parent_course_id: courseIds[0],
			},
		)
		announcementId = Number(announcement.data.data.id)
		await api.pcPost('mcp/tokens', { name: TOKEN })
		const { data } = await api.pcPost<{ data: { id: number } }>(
			'access-passes',
			{
				name: PASS,
				scope_type: 'specific',
				limit_type: 'unlimited',
				course_ids: [courseIds[0], DELETED_COURSE_ID],
			},
		)
		passId = Number(data.data.id)
	})

	test.afterAll(async () => {
		await api.pcDelete(`access-passes/${passId}`)
		await api.deleteCourses(courseIds)
		await dispose()
	})

	for (const width of [390, 768]) {
		test(`#463 Token ${width}：名稱一行、頁面不橫捲、撤銷點得到`, async ({
			page,
		}) => {
			const row = await openTokens(page, width)
			expect(
				await page.evaluate(() => document.documentElement.scrollWidth),
			).toBe(width)
			const name = row.getByText(TOKEN)
			expect((await name.boundingBox())!.height).toBeLessThanOrEqual(24)
			await row.getByRole('button', { name: '檢視' }).click({ trial: true })
			const menu = await openMenu(page, row)
			await menu.getByText('撤銷').click({ trial: true })
		})
	}

	test('#494 Token：檢視、撤銷前先確認', async ({ page }) => {
		const row = await openTokens(page, 1440)
		await row.getByRole('button', { name: '檢視' }).click()
		const plaintext = page.locator('.ant-modal:visible')
		await expect(plaintext).toBeVisible()
		await plaintext.getByRole('button', { name: '我已複製，關閉' }).click()
		await expect(plaintext).toHaveCount(0)

		await (await openMenu(page, row)).getByText('撤銷').click()
		await expect(modal(page)).toContainText(TOKEN)
		await modal(page).getByRole('button', { name: /取\s?消/ }).click()
		await expect(modal(page)).toHaveCount(0)
		await expect(row).toBeVisible()

		await (await openMenu(page, row)).getByText('撤銷').click()
		await modal(page).getByRole('button', { name: '確定撤銷' }).click()
		await expect(row).toHaveCount(0)
	})

	test('#494 公告：刪除、還原、永久刪除都先確認', async ({ page }) => {
		const pane = await openAnnouncements(page)
		const row = rowOf(pane, `公告 ${STAMP}`)
		await expect(row.getByRole('button', { name: '編輯' })).toBeVisible()

		await (await openMenu(page, row)).getByText('刪除').click()
		await modal(page).getByRole('button', { name: '確認刪除' }).click()
		const restore = row.getByRole('button', { name: '還原' })
		await expect(restore).toBeVisible()
		await expect(modal(page)).toHaveCount(0)

		await restore.click()
		await expect(modal(page)).toContainText('確定要還原此公告？')
		await modal(page).getByRole('button', { name: /還\s?原/ }).click()
		await expect(row.getByRole('button', { name: '編輯' })).toBeVisible()
		await expect(modal(page)).toHaveCount(0)

		await (await openMenu(page, row)).getByText('刪除').click()
		await modal(page).getByRole('button', { name: '確認刪除' }).click()
		await expect(restore).toBeVisible()
		await expect(modal(page)).toHaveCount(0)
		await (await openMenu(page, row)).getByText('永久刪除').click()
		await expect(modal(page)).toContainText('永久刪除')
		await expect(modal(page)).toContainText('刪除後無法復原')
		await modal(page).getByRole('button', { name: /取\s?消/ }).click()
		await expect(modal(page)).toHaveCount(0)
		await expect(row).toBeVisible()

		// 刪除失敗：顯示失敗，公告留在列表
		const endpoint = /power-course\/announcements\/\d+/
		await page.route(endpoint, (route) =>
			route.request().method() === 'DELETE'
				? route.fulfill({
						status: 400,
						json: { code: 'delete_failed', message: '刪除公告失敗' },
					})
				: route.fallback(),
		)
		await (await openMenu(page, row)).getByText('永久刪除').click()
		await modal(page).getByRole('button', { name: '確認刪除' }).click()
		await expect(page.locator('.ant-notification-notice')).toContainText(
			'刪除公告失敗',
		)
		await expect(page.getByText('公告已永久刪除')).toHaveCount(0)
		await expect(row).toBeVisible()
		await page.unroute(endpoint)
		await expect(modal(page)).toHaveCount(0)

		// 確認後真的刪除：列表立即消失，後端也查不到
		await (await openMenu(page, row)).getByText('永久刪除').click()
		await modal(page).getByRole('button', { name: '確認刪除' }).click()
		await expect(page.getByText('公告已永久刪除')).toBeVisible()
		await expect(row).toHaveCount(0)
		expect((await api.pcGet(`announcements/${announcementId}`)).status).toBe(404)
	})

	test('#493 通行證名稱：顏色與課程列表相同，鍵盤可進入編輯頁', async ({
		page,
	}) => {
		const color = (locator: Locator) =>
			locator.evaluate((element) => getComputedStyle(element).color)
		await page.setViewportSize({ width: 1440, height: 900 })
		await navigateToAdmin(page, '/courses')
		const courseColor = await color(
			page.locator('.ant-table-row').getByText(/^E2E #488/).first(),
		)

		await navigateToAdmin(page, '/access-passes')
		const link = rowOf(page, PASS).getByRole('link', { name: PASS })
		await expect(link).toHaveAttribute(
			'href',
			new RegExp(`#/access-passes/edit/${passId}$`),
		)
		expect(await color(link)).toBe(courseColor)
		expect(await color(link.getByText(PASS))).toBe(courseColor)
		await link.focus()
		await page.keyboard.press('Enter')
		await expect(page).toHaveURL(new RegExp(`access-passes/edit/${passId}`))
	})

	for (const width of [390, 1024]) {
		test(`#493 通行證名稱 ${width}：點了進入編輯頁`, async ({ page }) => {
			await page.setViewportSize({ width, height: 900 })
			await navigateToAdmin(page, '/access-passes')
			await rowOf(page, PASS).getByRole('link', { name: PASS }).click()
			await expect(page).toHaveURL(new RegExp(`access-passes/edit/${passId}`))
		})
	}

	test('#488 特定課程：舊課程顯示名稱、已刪除的顯示編號，存檔編號不變', async ({
		page,
	}) => {
		await page.setViewportSize({ width: 1440, height: 900 })
		await navigateToAdmin(page, `/access-passes/edit/${passId}`)
		const select = page
			.locator('.ant-form-item', { hasText: '特定課程' })
			.locator('.ant-select-multiple')
		await expect(select).toContainText(OLD_COURSE)
		await expect(select).toContainText(String(DELETED_COURSE_ID))

		await page.getByRole('button', { name: /儲\s?存/ }).first().click()
		await expect(
			page.locator('.ant-notification-notice, .ant-message-notice').first(),
		).toBeVisible()
		const saved = async () =>
			(
				await api.pcGet<{ data: TPass } & TPass>(`access-passes/${passId}`)
			).data
		const body = await saved()
		expect((body.data ?? body).course_ids.map(Number)).toEqual([
			courseIds[0],
			DELETED_COURSE_ID,
		])

		await page.goto('about:blank')
		await navigateToAdmin(page, `/access-passes/edit/${passId}`)
		await expect(select).toContainText(OLD_COURSE)
		// 清除單一課程
		await select
			.locator('.ant-tag, .ant-select-selection-item')
			.filter({ hasText: String(DELETED_COURSE_ID) })
			.first()
			.locator('.anticon-close')
			.click()
		await expect(select).not.toContainText(String(DELETED_COURSE_ID))
		await expect(select).toContainText(OLD_COURSE)
	})
})
