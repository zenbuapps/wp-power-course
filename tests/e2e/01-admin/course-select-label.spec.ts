/**
 * 課程選單的已選項目顯示課程名稱（Issue #432）
 *
 * - 設定 → 自動授予：設定 API 回傳數字編號，課程選項是字串，型別不同對不上
 * - 信件 → 選擇課程：選單只載入前 10 門，已選的舊課程不在其中
 * - 兩處都不能改變存檔後的課程編號
 */
import { test, expect, type Locator, type Page } from '@playwright/test'

import { navigateToAdmin } from '../helpers/admin-page'
import { setupApiFromBrowser, type ApiClient } from '../helpers/api-client'

test.setTimeout(180_000)

/** 刻意取長名稱，順便驗證手機上不會把「移除」按鈕推出卡片 */
const OLD_COURSE =
	'E2E #432 舊課程：從零開始學會網站架設與內容經營的完整實戰教學全集'
const NEW_COURSE = 'E2E #432 新課程'
/** 選單一次載入 20 門，墊到舊課程一定排在後面 */
const FILLER_COUNT = 20
const DELETED_COURSE_ID = 99999999

type TAutoGrant = {
	course_id: number
	limit_type: string
	limit_value: number | null
	limit_unit: string | null
}

let api: ApiClient
let dispose: () => Promise<void>
let oldId: number
let newId: number
let emailId: number
let courseIds: number[] = []
let originalAutoGrant: TAutoGrant[] = []

const getAutoGrant = async (): Promise<TAutoGrant[]> => {
	const resp = await api.pcGet<{ data: { auto_grant_courses: TAutoGrant[] } }>(
		'settings',
	)
	return resp.data.data.auto_grant_courses
}

/** 不限期的自動授予設定 */
const unlimited = (course_id: number): TAutoGrant => ({
	course_id,
	limit_type: 'unlimited',
	limit_value: null,
	limit_unit: null,
})

const saveAutoGrant = (auto_grant_courses: TAutoGrant[]) =>
	api.pcPost('settings', { auto_grant_courses })

const openAutoGrant = async (page: Page, rows: number): Promise<Locator> => {
	await navigateToAdmin(page, '/settings')
	await page.getByRole('tab', { name: /自動授予|Auto-grant/ }).click()
	const pane = page.locator('.ant-tabs-tabpane-active')
	await expect(pane.locator('.ant-card')).toHaveCount(rows)
	return pane
}

/** 每張卡片第一個 Select 是課程 */
const courseLabel = (pane: Locator, index: number) =>
	pane
		.locator('.ant-card')
		.nth(index)
		.locator('.ant-select')
		.first()
		.locator('.ant-select-selection-item')

test.describe('課程選單顯示已選課程名稱 #432', () => {
	test.beforeAll(async ({ browser }) => {
		const setup = await setupApiFromBrowser(browser)
		api = setup.api
		dispose = setup.dispose

		oldId = await api.createCourse(OLD_COURSE)
		courseIds.push(oldId)
		await api.wcPost(`products/${oldId}`, {
			date_created: '2001-01-01T00:00:00',
		})
		for (let i = 0; i < FILLER_COUNT; i++) {
			courseIds.push(await api.createCourse(`E2E #432 墊檔 ${i}`))
		}
		newId = await api.createCourse(NEW_COURSE)
		courseIds.push(newId)

		originalAutoGrant = await getAutoGrant()
		emailId = await api.createEmailTemplate()
	})

	test.afterAll(async () => {
		await saveAutoGrant(originalAutoGrant)
		await api.deleteEmailTemplate(emailId)
		await api.deleteCourses(courseIds)
		await dispose()
	})

	test('自動授予：新舊課程都顯示名稱，已刪除的顯示編號，存檔後編號不變', async ({
		page,
	}) => {
		const saved = [newId, oldId, DELETED_COURSE_ID].map(unlimited)
		await saveAutoGrant(saved)

		const pane = await openAutoGrant(page, 3)
		await expect(courseLabel(pane, 0)).toHaveText(NEW_COURSE)
		await expect(courseLabel(pane, 1)).toHaveText(OLD_COURSE)
		await expect(courseLabel(pane, 2)).toHaveText(String(DELETED_COURSE_ID))

		// 展開選單時，已選的課程要標示為選中
		await pane
			.locator('.ant-card')
			.first()
			.locator('.ant-select')
			.first()
			.click()
		await expect(
			page.locator('.ant-select-dropdown .ant-select-item-option-selected'),
		).toContainText(NEW_COURSE)
		await page.keyboard.press('Escape')

		const reloaded = page.waitForEvent('load')
		await page.getByRole('button', { name: /儲\s*存|Save/ }).click()
		await reloaded
		expect(await getAutoGrant()).toEqual(saved)
	})

	test('自動授予 390：課程名稱很長時「移除」按鈕仍在卡片內', async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 1000 })
		await saveAutoGrant([unlimited(oldId)])
		const pane = await openAutoGrant(page, 1)
		await expect(courseLabel(pane, 0)).toHaveText(OLD_COURSE)
		const card = await pane.locator('.ant-card-body').boundingBox()
		const remove = await pane
			.getByRole('button', { name: /移\s*除|Remove/ })
			.boundingBox()
		expect((remove?.x ?? 0) + (remove?.width ?? 0)).toBeLessThanOrEqual(
			(card?.x ?? 0) + (card?.width ?? 0) - 23,
		)
	})

	test('自動授予：可以搜尋課程、清除選取', async ({ page }) => {
		await saveAutoGrant([unlimited(newId)])
		const pane = await openAutoGrant(page, 1)
		const select = pane
			.locator('.ant-card')
			.first()
			.locator('.ant-select')
			.first()
		await expect(courseLabel(pane, 0)).toHaveText(NEW_COURSE)

		await select.hover()
		await select.locator('.ant-select-clear').click()
		await expect(courseLabel(pane, 0)).toHaveCount(0)

		await select.locator('input').fill(OLD_COURSE)
		await page
			.locator('.ant-select-dropdown .ant-select-item-option', {
				hasText: OLD_COURSE,
			})
			.click()
		await expect(courseLabel(pane, 0)).toHaveText(OLD_COURSE)
	})

	test('講師列表：單選的課程篩選可以選取與清除', async ({ page }) => {
		await navigateToAdmin(page, '/teachers')
		const select = page
			.locator('.ant-form-item', { hasText: /負責課程|Taught courses/ })
			.locator('.ant-select')
		await select.click()
		await page
			.locator('.ant-select-dropdown .ant-select-item-option', {
				hasText: NEW_COURSE,
			})
			.click()
		const selected = select.locator('.ant-select-selection-item')
		await expect(selected).toHaveText(NEW_COURSE)
		await select.hover()
		await select.locator('.ant-select-clear').click()
		await expect(selected).toHaveCount(0)
	})

	test('信件：已選的舊課程顯示名稱，存檔後編號與型別不變', async ({ page }) => {
		const getCourseIds = async () => {
			const resp = await api.peGet<{ condition: { course_ids: unknown[] } }>(
				`emails/${emailId}`,
			)
			return resp.data.condition.course_ids
		}
		await api.pePostForm(`emails/${emailId}`, {
			'condition[trigger_condition]': 'each',
			'condition[course_ids][0]': oldId,
			'condition[course_ids][1]': newId,
			'condition[sending][type]': 'now',
		})
		const before = await getCourseIds()
		expect(before.map(Number)).toEqual([oldId, newId])

		await navigateToAdmin(page, `/emails/edit/${emailId}`)
		const tags = page.locator('.pc-send-condition__fields .ant-tag')
		await expect(tags).toHaveText([OLD_COURSE, NEW_COURSE])

		const updated = page.waitForResponse(
			(resp) =>
				resp.request().method() === 'POST' &&
				resp.url().includes(`power-email/emails/${emailId}`),
		)
		await page
			.getByRole('button', { name: /儲\s*存|Save/ })
			.first()
			.click()
		expect((await updated).status()).toBeLessThan(400)
		expect(await getCourseIds()).toEqual(before)
	})
})
