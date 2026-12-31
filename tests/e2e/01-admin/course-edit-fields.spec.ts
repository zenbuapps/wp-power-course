/**
 * 課程編輯的網址、問與答、分析篩選欄位（Issue #476 #477 #481）
 */
import { test, expect, type Locator, type Page } from '@playwright/test'

import { clickTab, navigateToAdmin } from '../helpers/admin-page'
import { setupApiFromBrowser, type ApiClient } from '../helpers/api-client'

test.setTimeout(180_000)

const COURSE_SLUG = 'e2e-測試是一門課'
const CHAPTER_SLUG = 'e2e-第一單元'
const QUESTION = '上課需要準備什麼樣的相機？手機可以嗎？'
const LONG_BUNDLE =
	'E2E 攝影全套組合包：相機入門、修圖進階、商業攝影與燈光布置完整方案'

let api: ApiClient
let dispose: () => Promise<void>
let courseId: number
let chapterId: number

type TSlugRecord = { slug: string }

const encoded = (slug: string) => encodeURIComponent(slug).toLowerCase()

const getCourseSlug = async (): Promise<string> =>
	(await api.pcGet<TSlugRecord>(`courses/${courseId}`)).data.slug

const getChapterSlug = async (): Promise<string> =>
	(
		await api.pcGet<TSlugRecord[]>('chapters', {
			meta_key: 'parent_course_id',
			meta_value: String(courseId),
		})
	).data[0].slug

const openTab = async (
	page: Page,
	tab: string,
	width: number,
): Promise<Locator> => {
	await page.setViewportSize({ width, height: 900 })
	await navigateToAdmin(page, `/courses/edit/${courseId}`)
	await clickTab(page, tab)
	await page.waitForLoadState('networkidle')
	return page.locator('.ant-tabs-tabpane-active').first()
}

const saveCourse = async (page: Page) => {
	const saved = page.waitForResponse(
		(response) =>
			response.request().method() !== 'GET' &&
			response.url().includes(`power-course/courses/${courseId}`),
	)
	await page
		.locator('.sticky-card-actions .ant-card-actions')
		.last()
		.getByRole('button', { name: /儲\s?存/ })
		.click()
	expect((await saved).status()).toBe(200)
}

const saveChapter = async (page: Page, pane: Locator) => {
	const saved = page.waitForResponse(
		(response) =>
			response.request().method() !== 'GET' &&
			response.url().includes(`power-course/chapters/${chapterId}`),
	)
	// 存檔後會重抓章節並重設表單，等它完成再繼續操作
	const refetched = page.waitForResponse(
		(response) =>
			response.request().method() === 'GET' &&
			response.url().includes('power-course/chapters?'),
	)
	await pane.getByRole('button', { name: '儲存章節' }).click()
	expect((await saved).status()).toBe(200)
	await refetched
	await page.waitForLoadState('networkidle')
}

test.describe('課程編輯欄位', () => {
	test.beforeAll(async ({ browser }) => {
		const setup = await setupApiFromBrowser(browser)
		api = setup.api
		dispose = setup.dispose
		const created = await api.createCourseWithChapters(
			'E2E #481 中文網址課程',
			'1000',
			[{ name: 'E2E 第一單元', slug: CHAPTER_SLUG }],
			COURSE_SLUG,
		)
		courseId = created.courseId
		chapterId = created.chapterIds[0]
		await api.pcPostForm('bundle_products', {
			name: LONG_BUNDLE,
			status: 'publish',
			bundle_type: 'bundle',
			link_course_ids: [courseId],
			pbp_product_ids: [courseId],
			pbp_product_quantities: JSON.stringify({ [courseId]: 1 }),
		})
	})

	test.afterAll(async () => {
		await api.deleteCourses([courseId])
		await dispose()
	})

	test('#481 課程：顯示中文，直接儲存網址不變，改成新的中文網址打得開', async ({
		page,
	}) => {
		const original = await getCourseSlug()
		expect(original).toBe(encoded(COURSE_SLUG))

		const pane = await openTab(page, '課程描述', 1440)
		const input = pane.locator('.pc-slug-input input')
		await expect(input).toHaveValue(COURSE_SLUG)
		await saveCourse(page)
		expect(await getCourseSlug()).toBe(original)

		// 含有不合法的 % 也不會壞掉
		await input.fill('100%的%zz課%e6%b8')
		await expect(input).toHaveValue('100%的%zz課%e6%b8')

		const next = 'e2e-改過的課程網址'
		await input.fill('e2e-改過的')
		await input.press('End')
		await input.pressSequentially('課程網址')
		await expect(input).toHaveValue(next)
		await saveCourse(page)
		const slug = await getCourseSlug()
		expect(slug).toBe(encoded(next))
		const response = await page.request.get(`/product/${slug}/`, {
			maxRedirects: 0,
		})
		expect(response.status()).toBe(200)
	})

	test('#481 章節：欄位名稱與顯示中文，直接儲存網址不變，改成新的中文網址', async ({
		page,
		context,
	}) => {
		await context.grantPermissions(['clipboard-read', 'clipboard-write'])
		const original = await getChapterSlug()
		expect(original).toBe(encoded(CHAPTER_SLUG))

		const pane = await openTab(page, '章節管理', 1440)
		await pane.locator('.pc-chapter-row__name p').first().click()
		await expect(pane.getByText('章節網址')).toBeVisible()
		const input = pane.locator('.pc-slug-input input')
		await expect(input).toHaveValue(CHAPTER_SLUG)
		await saveChapter(page, pane)
		expect(await getChapterSlug()).toBe(original)

		const next = 'e2e-改過的單元'
		await input.fill(next)
		// 複製出來的是編碼後、可以直接使用的網址
		await pane
			.locator('.pc-slug-input .ant-input-group-addon')
			.last()
			.locator('svg, .anticon, .ant-typography-copy')
			.first()
			.click()
		await expect
			.poll(() => page.evaluate(() => navigator.clipboard.readText()))
			.toMatch(new RegExp(`${encoded(next)}$`))
		await saveChapter(page, pane)
		const slug = await getChapterSlug()
		expect(slug).toBe(encoded(next))
		const response = await page.request.get(`/classroom/${slug}/`, {
			maxRedirects: 0,
		})
		expect(response.status()).toBe(200)
	})

	test('#477 問題自動換行且不能存入換行', async ({ page }) => {
		const pane = await openTab(page, '問與答設定', 390)
		await pane.getByRole('button', { name: /新\s?增/ }).click()
		const question = pane.getByPlaceholder('請輸入問題').first()
		await question.click()
		await question.pressSequentially('第一句')
		await question.press('Enter')
		await expect(question).toHaveValue('第一句')
		await question.fill('第一行\n第二行')
		await expect(question).toHaveValue('第一行 第二行')

		await question.fill(QUESTION)
		const { scrollWidth, clientWidth, scrollHeight, clientHeight } =
			await question.evaluate((element) => ({
				scrollWidth: element.scrollWidth,
				clientWidth: element.clientWidth,
				scrollHeight: element.scrollHeight,
				clientHeight: element.clientHeight,
			}))
		expect(scrollWidth).toBeLessThanOrEqual(clientWidth)
		expect(scrollHeight).toBeLessThanOrEqual(clientHeight)
		expect(
			await page.evaluate(() => document.documentElement.scrollWidth),
		).toBe(390)
		await pane.locator('.anticon-holder').first().click({ trial: true })
		await pane.locator('.anticon-delete').first().click({ trial: true })

		await saveCourse(page)
		const { data } = await api.pcGet<{ qa_list: { question: string }[] }>(
			`courses/${courseId}`,
		)
		expect(data.qa_list[0].question).toBe(QUESTION)
	})

	test('#476 分析 390：標籤不超出卡片、看得到全名，空白標籤不佔位', async ({
		page,
	}) => {
		const pane = await openTab(page, '分析', 390)
		const tag = pane.locator('.ant-tag', { hasText: LONG_BUNDLE })
		await expect(tag).toBeVisible()
		const limit = await pane
			.locator('form')
			.evaluate((element) => element.getBoundingClientRect().right)
		for (const each of await pane.locator('form .ant-tag').all()) {
			const box = (await each.boundingBox())!
			expect(box.x + box.width).toBeLessThanOrEqual(limit)
		}
		await tag.hover()
		await expect(
			page.locator('.ant-tooltip:visible', { hasText: LONG_BUNDLE }),
		).toBeVisible()

		// 點標籤切換選取
		await expect(tag).not.toHaveClass(/ant-tag-blue/)
		await tag.click()
		await expect(tag).toHaveClass(/ant-tag-blue/)
		await tag.click()
		await expect(tag).not.toHaveClass(/ant-tag-blue/)

		// 控制項之間的距離一致：上一個控制項底部到下一個欄位頂端
		const items = pane.locator('form .ant-form-item:visible')
		const boxes = []
		for (const each of await items.all()) boxes.push((await each.boundingBox())!)
		const gaps = boxes
			.slice(1, 3)
			.map((box, index) =>
				Math.round(box.y - boxes[index].y - boxes[index].height),
			)
		expect(gaps[1]).toBe(gaps[0])
		expect(boxes[2].height).toBeLessThanOrEqual(40)
	})

	test('#476 分析 1440：搜尋按鈕與其他欄位底部對齊', async ({ page }) => {
		const pane = await openTab(page, '分析', 1440)
		const picker = (await pane.locator('.ant-picker').boundingBox())!
		const search = (await pane
			.getByRole('button', { name: /搜\s?尋/ })
			.boundingBox())!
		expect(Math.round(search.y + search.height)).toBe(
			Math.round(picker.y + picker.height),
		)
	})
})
