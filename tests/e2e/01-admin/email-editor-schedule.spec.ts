/**
 * 信件編輯器與排程作業（Issue #465 #467 #479 #484）
 *
 * 排程列表以固定回應取代 API，只驗畫面；欄位內容由 PHPUnit 的 ScheduledActionsTest 驗證。
 */
import { test, expect, type Page } from '@playwright/test'

import { clickTab, navigateToAdmin, waitForMessage } from '../helpers/admin-page'
import { setupApiFromBrowser, type ApiClient } from '../helpers/api-client'

test.setTimeout(180_000)

let api: ApiClient
let dispose: () => Promise<void>
let emailId: number

test.beforeAll(async ({ browser }) => {
	const setup = await setupApiFromBrowser(browser)
	api = setup.api
	dispose = setup.dispose
	emailId = await api.createEmailTemplate()
})

test.afterAll(async () => {
	await api.deleteEmailTemplate(emailId)
	await dispose()
})

const STATUSES = [
	['pending', /等待中|Pending/],
	['in-progress', /執行中|In progress/i],
	['complete', /已完成|Complete/],
	['failed', /失敗|Failed/],
	['canceled', /已取消|Cancell?ed/],
] as const

/** Action Scheduler 寫入的失敗原文，裡面帶著 hook 名稱 */
const FAILED_REASON =
	'action failed via WP Cron: Scheduled action for power_email_send_users will not be executed as no callbacks are registered.'

const scheduledAction = (index: number, status: string) => ({
	id: 9000 + index,
	hook: 'power_email_send_users',
	status_name: status,
	status,
	args: { email_ids: [emailId], user_ids: [1] },
	group: 'power_email',
	log_entries: '<ol><li>UTC 時間</li></ol>',
	log_entries_local: `<ol><li><strong>2026-04-20 10:00:05</strong><br/>${FAILED_REASON}</li></ol>`,
	log_events: [
		{ time: '2026-04-20 09:50:00', event: 'created' },
		{ time: '2026-04-20 10:00:05', event: 'failed' },
	],
	claim_id: 0,
	recurrence: 'Non-repeating',
	schedule: '2026-04-20 02:00:00',
	schedule_local: '2026-04-20 10:00:00',
	emails: [{ id: emailId, name: '歡迎加入課程' }],
	recipients: [{ id: 1, name: '王小明', email: 'student@example.test' }],
	recipients_total: 1,
})

test('#465 #479 排程作業：看得懂寄什麼、寄給誰、何時寄', async ({ page }) => {
	const items = [
		...STATUSES.map(([status], index) => scheduledAction(index, status)),
		{
			...scheduledAction(5, 'pending'),
			schedule_local: '',
			emails: [{ id: 777001, name: null }],
			recipients: [{ id: 777002, name: null, email: null }],
		},
	]
	await page.route(/emails\/scheduled-actions/, (route) =>
		route.fulfill({
			json: items,
			headers: { 'X-WP-Total': String(items.length), 'X-WP-TotalPages': '1' },
		}),
	)
	await page.setViewportSize({ width: 1440, height: 1000 })
	await navigateToAdmin(page, '/emails')
	await clickTab(page, '排程作業')

	const pane = page.locator('.ant-tabs-tabpane-active')
	const rows = pane.locator('tbody tr.ant-table-row')
	await expect(rows).toHaveCount(items.length)
	for (const [index, [, label]] of STATUSES.entries()) {
		await expect(rows.nth(index).locator('.ant-tag')).toHaveText(label)
	}
	await expect(rows.first()).toContainText('王小明')
	await expect(rows.first()).toContainText('2026-04-20 10:00:00')
	await expect(rows.first()).toContainText(/2026-04-20 09:50:00\s*(已建立|Created)/)
	await expect(rows.first()).toContainText(/2026-04-20 10:00:05\s*(執行失敗|Failed)/)
	await expect(rows.last()).toContainText('#777001')
	await expect(rows.last()).toContainText('#777002')

	// 程式名稱、參數與執行紀錄原文只在展開列
	for (const text of ['power_email_send_users', 'action failed', 'email_ids', 'Non-repeating', 'Claim']) {
		await expect(pane).not.toContainText(text)
	}
	await rows.first().locator('.ant-table-row-expand-icon').click()
	await expect(pane.locator('.ant-table-expanded-row')).toContainText(FAILED_REASON)

	await rows.first().getByText('歡迎加入課程').click()
	await expect(page).toHaveURL(new RegExp(`/emails/edit/${emailId}`))
})

/** 編輯器三欄與所在卡片的位置 */
const editorBoxes = async (page: Page) => {
	const layout = page.locator('.arco-layout').first()
	await expect(layout).toBeVisible({ timeout: 60_000 })
	// 縮放由 ResizeObserver 算出，等版面穩定
	await page.waitForTimeout(500)
	return layout.evaluate((element) => ({
		columns: Array.from(element.children).map((column) => {
			const { left, right } = column.getBoundingClientRect()
			return { left, right }
		}),
		cardRight: element.closest('.ant-card-body')!.getBoundingClientRect().right,
	}))
}

for (const width of [1024, 1100, 1440]) {
	test(`#467 信件編輯器 ${width}：左中右三區完整可見、不重疊`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 900 })
		await navigateToAdmin(page, `/emails/edit/${emailId}`)
		const { columns, cardRight } = await editorBoxes(page)
		expect(columns).toHaveLength(3)
		expect(columns[1].left).toBeGreaterThanOrEqual(columns[0].right - 1)
		expect(columns[2].left).toBeGreaterThanOrEqual(columns[1].right - 1)
		expect(columns[2].right).toBeLessThanOrEqual(cardRight + 1)
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBeLessThanOrEqual(width)
	})
}

for (const width of [390, 768]) {
	test(`#467 信件編輯器 ${width}：改為提示，仍可儲存其他設定`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 900 })
		await navigateToAdmin(page, `/emails/edit/${emailId}`)
		await expect(
			page.getByText(/請用電腦編輯信件內容|edit the email content on a computer/),
		).toBeVisible({ timeout: 60_000 })
		await expect(page.locator('.arco-layout')).toHaveCount(0)
		await page.getByRole('button', { name: /儲存信件|Save email/i }).click()
		await waitForMessage(page, 'success')
	})
}

test('#484 編輯器文字跟著網站語言', async ({ page }) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await navigateToAdmin(page, `/emails/edit/${emailId}`)
	const layout = page.locator('.arco-layout').first()
	await expect(layout).toBeVisible({ timeout: 60_000 })
	const isChinese = await page.evaluate(() =>
		document.documentElement.lang.startsWith('zh'),
	)
	const left = layout.locator('> *').first()
	for (const [zh, en] of [
		['文字', 'Text'],
		['圖片', 'Image'],
		['按鈕', 'Button'],
	]) {
		await expect(left).toContainText(isChinese ? zh : en)
		await expect(left).not.toContainText(isChinese ? en : zh)
	}
})
