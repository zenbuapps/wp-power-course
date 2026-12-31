/**
 * 後台窄螢幕版面（Issue #431 #433 #434 #435）
 *
 * 量測元素實際位置與大小，不比對截圖。作業批改列表以固定回應取代 API，
 * 只驗版面，不需要準備學員繳交資料。
 */
import { test, expect, type Locator, type Page } from '@playwright/test'

import { navigateToAdmin } from '../helpers/admin-page'
import { setupApiFromBrowser, type ApiClient } from '../helpers/api-client'

test.setTimeout(180_000)

const ANNOUNCEMENT = 'E2E #434 直播改期通知'
const TRASHED = 'E2E #434 已結束的優惠'
const LONG_ASSIGNMENT =
	'第一章課後作業：請完成個人作品集網站的首頁設計稿並附上設計說明文件與參考資料'
const SUBMISSION_COUNT = 5

let api: ApiClient
let dispose: () => Promise<void>
let courseId: number
let studentId: number

type TBox = { x: number; y: number; width: number; height: number }

const box = async (locator: Locator): Promise<TBox> => {
	let result: TBox | null = null
	// 資料載入後表單會重新渲染，元素可能剛好被換掉，重試到量得到為止
	await expect(async () => {
		result = await locator.boundingBox()
		expect(result).not.toBeNull()
	}).toPass({ timeout: 10_000 })
	return result as unknown as TBox
}

const right = ({ x, width }: TBox) => x + width

const openCourseTab = async (
	page: Page,
	width: number,
	name: RegExp,
): Promise<Locator> => {
	await page.setViewportSize({ width, height: 1000 })
	await navigateToAdmin(page, `/courses/edit/${courseId}`)
	// 手機上頁籤可能收在「⋯」裡，直接觸發頁籤本身的 click
	await page
		.locator('.ant-tabs-tab-btn', { hasText: name })
		.first()
		.evaluate((element: HTMLElement) => element.click())
	// 等頁籤內的資料載入完，版面才穩定
	await page.waitForLoadState('networkidle')
	return page.locator('.ant-tabs-tabpane-active')
}

/** 文字（不含留白）的寬度與行數 */
const textMetrics = (locator: Locator) =>
	locator.evaluate((element) => {
		const range = document.createRange()
		range.selectNodeContents(element)
		return {
			width: range.getBoundingClientRect().width,
			lines: new Set(
				Array.from(range.getClientRects()).map((rect) => Math.round(rect.top)),
			).size,
		}
	})

test.describe('後台窄螢幕版面', () => {
	test.beforeAll(async ({ browser }) => {
		const setup = await setupApiFromBrowser(browser)
		api = setup.api
		dispose = setup.dispose
		courseId = await api.createCourse('E2E 窄螢幕版面課程')
		await api.updateCourse(courseId, { regular_price: '4999' })

		studentId = await api.ensureUserViaPowerhouse(
			'e2e_narrow_433',
			'e2e_narrow_433@test.local',
			'e2eNarrow433!Pass',
			['customer'],
			'窄螢幕學員',
		)
		await api.grantCourseAccess(studentId, courseId)

		for (const post_title of [ANNOUNCEMENT, TRASHED]) {
			const resp = await api.pcPost<{ data: { id: number | string } }>(
				'announcements',
				{ post_title, parent_course_id: courseId, post_status: 'publish' },
			)
			if (post_title === TRASHED) {
				await api.pcDelete(`announcements/${resp.data.data.id}`)
			}
		}
	})

	test.afterAll(async () => {
		await api.deleteUserViaPowerhouse(studentId)
		await api.deleteCourses([courseId])
		await dispose()
	})

	for (const width of [
		390,
		768,
		1024,
		1100,
		1440,
	]) {
		test(`#431 課程定價 ${width}：觀看時長選項不重疊`, async ({ page }) => {
			const pane = await openCourseTab(page, width, /課程定價|Course pricing/)
			const options = pane.locator('.w-avg .ant-radio-button-wrapper')
			await expect(options).toHaveCount(4)
			for (const option of await options.all()) {
				const { width: cell } = await box(option)
				const text = await textMetrics(option.locator('span').last())
				expect(text.width).toBeLessThanOrEqual(cell - 8)
			}

			const headings = await Promise.all(
				[
					pane.locator('form > div > div').nth(0),
					pane.locator('form > div > div').nth(1),
					pane.locator('form > div > div').nth(2),
				].map(box),
			)
			const [price, note, limit] = headings
			if (width === 390) {
				expect(note.y).toBeGreaterThan(price.y)
				expect(limit.y).toBeGreaterThan(note.y)
				expect(
					await page.evaluate(() => document.documentElement.scrollWidth),
				).toBeLessThanOrEqual(390)
				for (const id of ['is_free', 'hide_single_course']) {
					const label = pane.locator(`label[for$="${id}"]`)
					expect((await box(label)).height).toBeLessThanOrEqual(24)
				}
			} else if (width === 1440) {
				expect(note.y).toBe(price.y)
				expect(limit.y).toBe(price.y)
			} else {
				expect(note.y).toBe(price.y)
				expect(limit.y).toBeGreaterThan(price.y)
			}
		})
	}

	test('#433 學員 390：日期完整可見、按鈕不超出內容區', async ({ page }) => {
		const pane = await openCourseTab(page, 390, /^學員|^Students?/)
		const toolbar = pane
			.locator('.ant-space-compact', { has: page.locator('.ant-picker') })
			.locator('..')
		const picker = toolbar.locator('.ant-picker')
		const input = picker.locator('input')
		await input.fill('2026-12-28 23:59')
		await page.locator('.ant-picker-ok button').click()
		await expect(input).toHaveValue('2026-12-28 23:59')
		expect(
			await input.evaluate((element: HTMLInputElement) => {
				const context = document.createElement('canvas').getContext('2d')
				if (!context) return false
				context.font = getComputedStyle(element).font
				return context.measureText(element.value).width <= element.clientWidth
			}),
		).toBe(true)

		expect((await box(picker)).height).toBe(32)
		const limit = right(await box(pane.locator('.ant-table-wrapper')))
		const buttons = toolbar.locator('button')
		await expect(buttons).toHaveCount(3)
		for (const control of [picker, ...(await buttons.all())]) {
			const controlBox = await box(control)
			expect(controlBox.height).toBe(32)
			expect(right(controlBox)).toBeLessThanOrEqual(limit)
		}
	})

	for (const width of [390, 768]) {
		test(`#433 學員 ${width}：「已授權課程」標題單行`, async ({ page }) => {
			const pane = await openCourseTab(page, width, /^學員|^Students?/)
			await expect(pane.locator('tbody')).toContainText('窄螢幕學員')
			const labels = pane
				.locator('thead th', { hasText: /已授權課程|Granted courses/ })
				.locator('span')
			for (const label of [labels.nth(0), labels.nth(1)]) {
				expect((await textMetrics(label)).lines).toBe(1)
			}
		})
	}

	test('#434 課程公告 390：看得到標題，往右捲點得到操作', async ({ page }) => {
		const pane = await openCourseTab(page, 390, /課程公告|Announcements?/)
		const title = await box(pane.locator('td', { hasText: ANNOUNCEMENT }))
		const container = await box(pane.locator('.ant-table-container'))
		const actionHead = pane.locator('thead th').last()
		const visibleRight = Math.min(
			right(container),
			(await actionHead.evaluate(
				(element) => getComputedStyle(element).position,
			)) === 'sticky'
				? (await box(actionHead)).x
				: Infinity,
		)
		expect(visibleRight - title.x).toBeGreaterThanOrEqual(120)

		for (const [name, buttons] of [
			[ANNOUNCEMENT, [/編\s*輯|Edit/, /刪\s*除|Delete/]],
			[TRASHED, [/還\s*原|Restore/, /永久刪除|Delete permanently/]],
		] as const) {
			const row = pane.locator('tbody tr', { hasText: name })
			for (const button of buttons) {
				// trial：會捲到可見位置並確認沒有被其他元素蓋住，但不真的點下去
				await row.getByRole('button', { name: button }).click({ trial: true })
			}
		}
	})

	test('#434 課程公告 768：操作欄仍固定在右側', async ({ page }) => {
		const pane = await openCourseTab(page, 768, /課程公告|Announcements?/)
		const container = await box(pane.locator('.ant-table-container'))
		const actionHead = await box(pane.locator('thead th').last())
		expect(Math.round(right(actionHead))).toBe(Math.round(right(container)))
	})

	for (const width of [
		390,
		768,
		1024,
		1100,
		1440,
	]) {
		test(`#435 作業批改 ${width}：表頭單行、詳情欄位置`, async ({ page }) => {
			await page.route(
				/power-course\/assignment-submissions(\?|&|$)/,
				(route) =>
					route.fulfill({
						json: {
							items: Array.from({ length: SUBMISSION_COUNT }, (_, index) => ({
								id: index + 1,
								assignment_id: 1,
								user_id: 1,
								customer_name: '王小明',
								customer_email: 'student.with.long.name@example.test',
								assignment_title: LONG_ASSIGNMENT,
								course_id: courseId,
								course_title: 'E2E 窄螢幕版面課程',
								submitted_at: '2026-12-01 10:00:00',
								status: 'pending',
								attachments: [],
								unread_count: 0,
							})),
							total: SUBMISSION_COUNT,
						},
					}),
			)
			await page.setViewportSize({ width, height: 1000 })
			await navigateToAdmin(page, '/assignments')

			const wrapper = page.locator('.pc-assignment-submission-table')
			await expect(wrapper.locator('tbody tr')).toHaveCount(SUBMISSION_COUNT)
			expect((await box(wrapper.locator('thead'))).height).toBeLessThanOrEqual(
				56,
			)
			const wrapperRight = right(await box(wrapper))
			expect(
				right(await box(wrapper.locator('.ant-pagination'))),
			).toBeLessThanOrEqual(wrapperRight)

			const firstRow = wrapper.locator('tbody tr').first()
			if (width === 390) {
				const title = await box(
					firstRow.locator('td', { hasText: LONG_ASSIGNMENT }),
				)
				expect(wrapperRight - title.x).toBeGreaterThanOrEqual(120)
				return
			}
			const detail = firstRow.getByRole('button', {
				name: /查看詳情|View details/,
			})
			expect(right(await box(detail))).toBeLessThanOrEqual(wrapperRight)
			await detail.click()
			await expect(page.locator('.ant-drawer-open')).toBeVisible()
		})
	}

	for (const width of [1024, 1440]) {
		test(`#475 作業批改 ${width}：說明一行、按鈕同一排不超出內容區`, async ({
			page,
		}) => {
			await page.setViewportSize({ width, height: 1000 })
			await navigateToAdmin(page, '/assignments')
			const description = page.getByText(/跨課程查看|across courses/i).first()
			await expect(description).toBeVisible()
			expect((await textMetrics(description)).lines).toBe(1)

			const buttons = page.getByRole('button', { name: /匯出|匯入|Export|Import/ })
			await expect(buttons).toHaveCount(width === 1024 ? 2 : 3)
			const boxes = await Promise.all((await buttons.all()).map(box))
			expect(new Set(boxes.map(({ y }) => Math.round(y))).size).toBe(1)
			const card = await box(page.locator('.ant-card').first())
			for (const button of boxes) {
				expect(right(button)).toBeLessThanOrEqual(right(card) + 1)
			}

			// 收進「匯出」選單後，原本的兩種匯出都還在
			if (width === 1024) {
				await buttons.first().click()
				await expect(page.locator('.ant-dropdown-menu-item')).toHaveCount(2)
			}
		})
	}

	test('#491 作業詳情：最上方看得到誰、哪門課、哪份作業', async ({ page }) => {
		const submission = {
			id: 1,
			assignment_id: 1,
			user_id: 1,
			customer_name: '王小明',
			customer_email: 'student@example.test',
			assignment_title: LONG_ASSIGNMENT,
			course_id: courseId,
			course_title: 'E2E 窄螢幕版面課程',
			submitted_at: '2026-12-01 10:00:00',
			status: 'pending',
			text_body: '作業內容',
			feedback: '',
			attachments: [],
			unread_count: 0,
		}
		await page.route(/power-course\/assignment-submissions(\?|&|$)/, (route) =>
			route.fulfill({ json: { items: [submission], total: 1 } }),
		)
		await page.setViewportSize({ width: 390, height: 1000 })
		await navigateToAdmin(page, '/assignments')
		await page
			.getByRole('button', { name: /查看詳情|View details/ })
			.first()
			.evaluate((element: HTMLElement) => element.click())

		const summary = page.locator('.pc-assignment-detail__summary')
		for (const text of [
			'王小明',
			'student@example.test',
			'E2E 窄螢幕版面課程',
			LONG_ASSIGNMENT,
			'2026-12-01 10:00:00',
		]) {
			await expect(summary).toContainText(text)
		}
		const detail = page.locator('.pc-assignment-detail')
		await expect(detail).toContainText(/沒有附件|No attachments/)
		expect((await box(summary)).y).toBeLessThan(
			(await box(detail.getByText('作業內容'))).y,
		)
	})
})
