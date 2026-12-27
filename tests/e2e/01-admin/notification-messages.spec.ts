/**
 * 後台操作結果通知：Refine 預設通知要顯示白話中文，不出現英文與資源代號；
 * 失敗時保留後端給的具體原因。
 *
 * 寫入請求一律以 page.route 攔截，不會更動站台資料。
 */
import { test, expect, type Page } from '@playwright/test'
import { navigateToAdmin } from '../helpers/admin-page'

const REASON = '後端原因：資料庫忙碌中'

/** 攔截寫入請求：success 回成功（可帶後端 message），否則回 500 與具體原因 */
async function mockWrite(
	page: Page,
	url: RegExp,
	success: boolean,
	message = 'ok',
): Promise<void> {
	await page.route(url, (route) => {
		if ('GET' === route.request().method()) {
			return route.fallback()
		}
		return route.fulfill({
			status: success ? 200 : 500,
			json: { code: 'mock', message: success ? message : REASON, data: { id: 1 } },
		})
	})
}

/** 斷言只跳出一則通知，且全文與預期相同 */
async function expectOnlyNotice(page: Page, lines: string[]): Promise<void> {
	const notice = page.locator('.ant-notification-notice, .ant-message-notice')
	await expect(notice).toHaveCount(1)
	const text = await notice.innerText()
	expect(text.split('\n').map((line) => line.trim()).filter(Boolean)).toEqual(lines)
}

const createCourse = async (page: Page) => {
	await page.getByRole('button', { name: /新增課程/ }).click()
	await page
		.locator('.ant-dropdown-menu-item')
		.filter({ hasText: '站內課程' })
		.click()
}

const createEmail = (page: Page) =>
	page.getByRole('button', { name: /新增 Email/ }).click()

test.describe('後台操作結果通知', () => {
	const cases = [
		{
			name: '新增課程',
			hash: '/courses',
			url: /power-course\/courses/,
			act: createCourse,
			success: ['課程已新增'],
			error: ['新增課程失敗', REASON],
		},
		{
			name: '新增信件',
			hash: '/emails',
			url: /power-email\/emails/,
			act: createEmail,
			success: ['信件已新增'],
			error: ['新增信件失敗', REASON],
		},
	]

	for (const { name, hash, url, act, success, error } of cases) {
		test(`${name}成功時只顯示一則中文訊息`, async ({ page }) => {
			await navigateToAdmin(page, hash)
			await mockWrite(page, url, true)
			await act(page)
			await expectOnlyNotice(page, success)
		})

		test(`${name}失敗時保留後端原因`, async ({ page }) => {
			await navigateToAdmin(page, hash)
			await mockWrite(page, url, false)
			await act(page)
			await expectOnlyNotice(page, error)
		})
	}
})
