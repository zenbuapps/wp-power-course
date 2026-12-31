/**
 * 課程編輯「章節管理」「銷售方案」的編輯面板與底部列（Issue #466 #478 #495）
 */
import { test, expect, type Locator, type Page } from '@playwright/test'

import { navigateToAdmin } from '../helpers/admin-page'
import { setupApiFromBrowser, type ApiClient } from '../helpers/api-client'

test.setTimeout(180_000)

const CHAPTER_COUNT = 12
const BUNDLE_COUNT = 12

type TPanel = {
	tab: string
	hint: string
	emptyHint: string
	/** 清單項目的名稱（點了開啟編輯面板） */
	item: (pane: Locator, index: number) => Locator
	title: RegExp
}

const PANELS: TPanel[] = [
	{
		tab: '章節管理',
		hint: '點左邊的章節開始編輯',
		emptyHint: '先新增章節',
		item: (pane, index) => pane.locator('.pc-chapter-row__name p').nth(index),
		title: /正在編輯/,
	},
	{
		tab: '銷售方案',
		hint: '點左邊的銷售方案開始編輯',
		emptyHint: '先新增銷售方案',
		item: (pane, index) =>
			pane.locator('.pc-bundle-row__name .text-primary').nth(index),
		title: /編輯：/,
	},
]

let api: ApiClient
let dispose: () => Promise<void>
let courseId: number
let emptyCourseId: number

/** 手機上頁籤可能收在「⋯」裡，直接觸發頁籤本身的 click */
const clickTab = (page: Page, tab: string) =>
	page
		.locator('.ant-tabs-tab-btn', { hasText: tab })
		.first()
		.evaluate((element: HTMLElement) => element.click())

const openTab = async (
	page: Page,
	id: number,
	tab: string,
	width: number,
	height = 844,
): Promise<Locator> => {
	await page.setViewportSize({ width, height })
	await navigateToAdmin(page, `/courses/edit/${id}`)
	await clickTab(page, tab)
	await page.waitForLoadState('networkidle')
	return page.locator('.ant-tabs-tabpane-active').first()
}

const scrollY = (page: Page) => page.evaluate(() => Math.round(window.scrollY))

/** 標題中心點真的看得到（在畫面內，而且沒有被黏著列蓋住） */
const isReachable = (locator: Locator) =>
	locator.evaluate((element) => {
		const { left, top, width, height } = element.getBoundingClientRect()
		const hit = document.elementFromPoint(
			left + Math.min(width, 40) / 2,
			top + height / 2,
		)
		return !!hit && (element.contains(hit) || hit.contains(element))
	})

test.describe('編輯面板與底部列', () => {
	test.beforeAll(async ({ browser }) => {
		const setup = await setupApiFromBrowser(browser)
		api = setup.api
		dispose = setup.dispose
		const created = await api.createCourseWithChapters(
			'E2E #466 編輯面板課程',
			'1000',
			Array.from({ length: CHAPTER_COUNT }, (_, index) => ({
				name: `E2E 第 ${index + 1} 單元`,
				slug: `e2e-466-${index + 1}`,
			})),
		)
		courseId = created.courseId
		for (let index = 0; index < BUNDLE_COUNT; index++) {
			await api.pcPostForm('bundle_products', {
				name: `E2E 方案 ${index + 1}`,
				status: 'publish',
				bundle_type: 'bundle',
				link_course_ids: [courseId],
				pbp_product_ids: [courseId],
				pbp_product_quantities: JSON.stringify({ [courseId]: 1 }),
			})
		}
		emptyCourseId = await api.createCourse('E2E #495 空白課程')
	})

	test.afterAll(async () => {
		await api.deleteCourses([courseId, emptyCourseId])
		await dispose()
	})

	for (const { tab, hint, emptyHint, item, title } of PANELS) {
		for (const width of [390, 768]) {
			test(`#466 ${tab} ${width}：點了捲到面板，關閉後回到原位`, async ({
				page,
			}) => {
				const pane = await openTab(page, courseId, tab, width)
				await expect(pane.getByText(hint)).toBeHidden()

				const target = item(pane, 6)
				await target.scrollIntoViewIfNeeded()
				const before = await scrollY(page)
				await target.click()
				await page.waitForTimeout(1000)

				const heading = pane.getByText(title).first()
				expect(await isReachable(heading)).toBe(true)
				expect(await scrollY(page)).toBeGreaterThan(before)

				await pane.getByRole('button', { name: '關閉並回到清單' }).click()
				await expect(heading).toHaveCount(0)
				await expect
					.poll(async () => Math.abs((await scrollY(page)) - before))
					.toBeLessThanOrEqual(2)

				// 重複點同一個項目也要捲過去
				await target.click()
				await page.waitForTimeout(1000)
				expect(await isReachable(heading)).toBe(true)
				await target.scrollIntoViewIfNeeded()
				await target.click()
				await page.waitForTimeout(1000)
				expect(await isReachable(heading)).toBe(true)
			})
		}

		for (const width of [1280, 1440]) {
			test(`#495 ${tab} ${width}：沒選項目顯示提示，選了換成面板且不捲動`, async ({
				page,
			}) => {
				const pane = await openTab(page, courseId, tab, width, 900)
				await expect(pane.getByText(hint)).toBeVisible()
				const listBox = () =>
					item(pane, 0).evaluate((element) => {
						const { x, y, width: w } = element
							.closest('.pc-chapter-row, .pc-bundle-row')!
							.getBoundingClientRect()
						return [x, y, w].map(Math.round)
					})
				const before = await listBox()
				await item(pane, 0).click()
				await expect(pane.getByText(title).first()).toBeVisible()
				await page.waitForTimeout(1000)
				await expect(pane.getByText(hint)).toHaveCount(0)
				expect(await scrollY(page)).toBe(0)
				expect(await listBox()).toEqual(before)
				await expect(
					pane.getByRole('button', { name: '關閉並回到清單' }),
				).toHaveCount(0)
			})
		}

		test(`#495 ${tab}：1279 不顯示提示，清單是空的時候提示先新增`, async ({
			page,
		}) => {
			let pane = await openTab(page, courseId, tab, 1279, 900)
			await expect(item(pane, 0)).toBeVisible()
			await expect(pane.getByText(hint)).toBeHidden()

			pane = await openTab(page, emptyCourseId, tab, 1440, 900)
			await expect(pane.getByText(emptyHint)).toBeVisible()
		})

		test(`#495 ${tab}：刪除正在編輯的項目後回到提示`, async ({ page }) => {
			const pane = await openTab(page, courseId, tab, 1440, 900)
			const last = (tab === '章節管理' ? CHAPTER_COUNT : BUNDLE_COUNT) - 1
			await item(pane, last).click()
			await expect(pane.getByText(title).first()).toBeVisible()
			await pane
				.locator('.pc-chapter-row, .pc-bundle-row')
				.nth(last)
				.locator('button.ant-btn-dangerous')
				.click()
			await page
				.locator('.ant-popconfirm:visible .ant-popconfirm-buttons button')
				.last()
				.click()
			await expect(pane.getByText(hint)).toBeVisible({ timeout: 30_000 })
			await expect(pane.getByText(title)).toHaveCount(0)
		})
	}

	test('#466 有未儲存的修改時，關閉前先確認', async ({ page }) => {
		const pane = await openTab(page, courseId, '章節管理', 390)
		await item0(pane).click()
		const name = pane.locator('input#name')
		await name.fill('改了還沒存')
		const close = pane.getByRole('button', { name: '關閉並回到清單' })
		await close.click()
		const modal = page.locator('.ant-modal-confirm')
		await expect(modal).toContainText('要放棄尚未儲存的修改嗎？')
		await modal.getByRole('button', { name: '繼續編輯' }).click()
		await expect(name).toHaveValue('改了還沒存')
		await close.click()
		await modal.getByRole('button', { name: '放棄修改' }).click()
		await expect(close).toHaveCount(0)
	})

	for (const width of [390, 1440]) {
		test(`#478 ${width}：不需要儲存的頁籤沒有底部列`, async ({ page }) => {
			await openTab(page, courseId, '課程描述', width, 900)
			// 只取課程本身的底部列，不含面板的
			const footer = page.locator(
				'.sticky-card-actions .ant-card-actions:not(.ant-tabs .ant-card-actions)',
			)
			const nav = page.locator('.sticky-tabs-nav .ant-tabs-nav').first()
			const navTop = async () => {
				await page.evaluate(() => window.scrollTo(0, 0))
				return Math.round((await nav.boundingBox())!.y)
			}
			const top = await navTop()
			for (const tab of ['銷售方案', '章節管理', '學員', '分析']) {
				await clickTab(page, tab)
				await expect(footer).toHaveCount(0)
				await expect.poll(navTop).toBe(top)
			}
			for (const tab of ['課程描述', '課程定價']) {
				await clickTab(page, tab)
				await expect(footer.locator('.ant-switch')).toHaveCount(1)
				await expect(footer.getByRole('button', { name: /儲\s?存/ })).toBeVisible()
			}
		})
	}
})

function item0(pane: Locator): Locator {
	return PANELS[0].item(pane, 0)
}
