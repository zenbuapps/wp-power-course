/**
 * 學員編輯視窗內的浮層：確認框、下拉選單、日曆不可被視窗蓋住，
 * 滑鼠與鍵盤都要能操作。
 *
 * 備註清單與寫入請求以 page.route 模擬，不會更動站台資料。
 */
import { test, expect, type Locator, type Page } from '@playwright/test'
import { navigateToAdmin, waitForTableLoaded } from '../helpers/admin-page'

const NOTE = 'E2E 浮層測試備註'

/** 開啟第一位學員的編輯視窗，回傳視窗與收到的刪除請求網址 */
async function openModal(page: Page): Promise<{ modal: Locator; deleted: string[] }> {
	const deleted: string[] = []

	await page.route(/power-course\/users\/\d+(\?|$)/, async (route) => {
		if ('GET' !== route.request().method()) {
			return route.fallback()
		}
		const response = await route.fetch()
		const json = await response.json()
		return route.fulfill({
			response,
			json: {
				...json,
				contact_remarks: [
					{
						id: '987654',
						content: `<p>${NOTE}</p>`,
						date_created: '2026-01-02 03:04:05',
						customer_note: false,
						added_by: 'e2e',
					},
				],
			},
		})
	})
	await page.route(/power-course\/contact-remarks/, (route) => {
		if ('DELETE' === route.request().method()) {
			deleted.push(new URL(route.request().url()).pathname)
		}
		return route.fulfill({ status: 200, json: { code: 'ok', message: 'ok', data: {} } })
	})

	await navigateToAdmin(page, '/students')
	await waitForTableLoaded(page)
	await page.locator('.ant-table-row p.cursor-pointer').first().click()

	const modal = page.locator('.student-edit-modal')
	await expect(modal.getByText(NOTE)).toBeVisible({ timeout: 15_000 })
	return { modal, deleted }
}

const deleteButton = (modal: Locator) => modal.locator('.ant-timeline .refine-delete-button')

/** 元素中心點最上層就是它自己，代表沒有被其他東西蓋住 */
async function expectOnTop(target: Locator): Promise<void> {
	await expect(target).toBeVisible()
	await expect
		.poll(() =>
			target.evaluate((el) => {
				const { x, y, width, height } = el.getBoundingClientRect()
				const top = document.elementFromPoint(x + width / 2, y + height / 2)
				return !!top && (el === top || el.contains(top))
			}),
		)
		.toBe(true)
}

// 刪除成功後會重新讀取學員資料，測試結束時請求可能還在路上
test.afterEach(({ page }) => page.unrouteAll({ behavior: 'ignoreErrors' }))

for (const width of [1440, 390]) {
	test.describe(`學員編輯視窗浮層（寬 ${width}）`, () => {
		test.use({ viewport: { width, height: 844 } })

		test('滑鼠可取消與確認刪除備註', async ({ page }) => {
			const { modal, deleted } = await openModal(page)
			const popup = page.locator('.ant-popconfirm:visible')

			await deleteButton(modal).click()
			await expectOnTop(popup.getByRole('button', { name: /取\s?消/ }))
			await popup.getByRole('button', { name: /取\s?消/ }).click()
			await expect(popup).toHaveCount(0)
			expect(deleted).toHaveLength(0)

			await deleteButton(modal).click()
			await popup.getByRole('button', { name: /確\s?認/ }).click()
			await expect.poll(() => deleted.length).toBe(1)
			expect(deleted[0]).toContain('contact-remarks/987654')
			await expect(modal).toBeVisible()
		})

		test('鍵盤可取消與確認刪除備註', async ({ page }) => {
			const { modal, deleted } = await openModal(page)
			const popup = page.locator('.ant-popconfirm:visible')
			const cancel = popup.getByRole('button', { name: /取\s?消/ })
			const confirm = popup.getByRole('button', { name: /確\s?認/ })

			await deleteButton(modal).focus()
			await page.keyboard.press('Enter')
			await expectOnTop(cancel)
			await page.keyboard.press('Tab')
			await expect(cancel).toBeFocused()
			await page.keyboard.press('Enter')
			await expect(popup).toHaveCount(0)
			expect(deleted).toHaveLength(0)

			await deleteButton(modal).focus()
			await page.keyboard.press('Enter')
			await expectOnTop(confirm)
			await page.keyboard.press('Tab')
			await page.keyboard.press('Tab')
			await expect(confirm).toBeFocused()
			await page.keyboard.press('Enter')
			await expect.poll(() => deleted.length).toBe(1)
		})

		test('編輯模式的下拉選單與日曆不被視窗蓋住', async ({ page }) => {
			const { modal } = await openModal(page)
			await modal.getByRole('button', { name: /編輯用戶/ }).click()

			await modal.locator('.ant-picker').first().click()
			await expectOnTop(page.locator('.ant-picker-dropdown:visible .ant-picker-cell-in-view').first())
			await page.keyboard.press('Escape')

			await modal.getByRole('tab', { name: '自動填入' }).click()
			await modal.locator('.ant-tabs-tabpane-active .ant-select').first().click()
			await expectOnTop(page.locator('.ant-select-dropdown:visible .ant-select-item-option').first())
		})
	})
}
