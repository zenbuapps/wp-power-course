/**
 * 前台銷售頁與教室的顯示（Issue #471 #483 #487）
 *
 * 量測元素實際位置與大小，不比對截圖。
 * #470（觀看期限文字）由 PHPUnit 的 ExpiredLabelWithAccessPassTest 驗證。
 */
import { test, expect, type Locator } from '@playwright/test'

import { setupApiFromBrowser, type ApiClient } from '../helpers/api-client'

test.setTimeout(180_000)

let api: ApiClient
let dispose: () => Promise<void>
let courseId: number
let courseUrl: string
let courseSlug: string
let parentSlug: string
const announcementIds: number[] = []

const height = async (locator: Locator) =>
	(await locator.boundingBox())?.height ?? 0
const top = async (locator: Locator) => (await locator.boundingBox())?.y ?? NaN

test.beforeAll(async ({ browser }) => {
	const setup = await setupApiFromBrowser(browser)
	api = setup.api
	dispose = setup.dispose

	const stamp = Date.now()
	const chapters = ['第一章 認識相機', '1-1 機身', '1-2 鏡頭'].map(
		(name, index) => ({ name, slug: `e2e-clarity-${stamp}-${index}` }),
	)
	const course = await api.createCourseWithChapters(
		'E2E 前台顯示課程',
		'1000',
		chapters,
		`e2e-clarity-${stamp}`,
	)
	courseId = course.courseId
	courseSlug = course.courseSlug
	parentSlug = course.chapterSlugs[0]
	courseUrl = await api.getCourseUrl(courseId)

	// 後兩章移到第一章底下
	const [parentId] = course.chapterIds
	const tree = course.chapterIds.map((id, index) => ({
		id: String(id),
		depth: index ? '1' : '0',
		menu_order: String(index),
		name: chapters[index].name,
		slug: course.chapterSlugs[index],
		parent_id: String(index ? parentId : courseId),
	}))
	await api.pcPost('chapters/sort', { from_tree: tree, to_tree: tree })
	await api.pcPostForm(`chapters/${parentId}`, { enable_comment: 'yes' })

	await api.updateCourse(courseId, {
		is_popular: 'yes',
		is_featured: 'yes',
		show_join: 'yes',
		show_total_sales: 'yes',
	})

	for (const [title, content] of [
		['短公告', '<p>本週六停課一次。</p>'],
		['寬螢幕放得下、手機放不下', `<p>${'這是一段中等長度的公告內容。'.repeat(8)}</p>`],
	]) {
		const { data } = await api.pcPost<{ data: { id: number | string } }>(
			'announcements',
			{
				post_title: title,
				post_content: content,
				parent_course_id: courseId,
				post_status: 'publish',
			},
		)
		announcementIds.push(Number(data.data.id))
	}
})

test.afterAll(async () => {
	for (const id of announcementIds) {
		await api.wpDelete(`pc_announcement/${id}`, { force: 'true' })
	}
	await api.deleteCourses([courseId])
	await dispose()
})

test('#471 公告沒有被截斷就沒有展開按鈕，縮窄後才出現且可用', async ({
	page,
}) => {
	await page.setViewportSize({ width: 1440, height: 900 })
	await page.goto(courseUrl)
	const cards = page.locator('#pc-announcement-section .pc-alert')
	await expect(cards).toHaveCount(2)
	const short = cards.filter({ hasText: '短公告' })
	const long = cards.filter({ hasText: '寬螢幕放得下' })
	for (const card of [short, long]) {
		await expect(card.locator('.pc-announcement-toggle')).toBeHidden()
	}

	await page.setViewportSize({ width: 390, height: 900 })
	await expect(short.locator('.pc-announcement-toggle')).toBeHidden()
	const button = long.locator('.pc-announcement-toggle button')
	const content = long.locator('.pc-announcement-content')
	await expect(button).toBeVisible()
	await expect(content).toHaveAttribute('aria-expanded', 'false')
	const collapsed = await height(content)
	await button.click()
	await expect(content).toHaveAttribute('aria-expanded', 'true')
	expect(await height(content)).toBeGreaterThan(collapsed)
})

for (const width of [390, 1440]) {
	test(`#487 銷售頁 ${width}：同一排標籤高度與字級一致`, async ({ page }) => {
		await page.setViewportSize({ width, height: 900 })
		await page.goto(courseUrl)
		const badges = page
			.locator('#courses-product__feature-content span')
			.filter({ has: page.locator('svg') })
			.filter({ hasText: /熱門課程|精選課程|開始學習|Popular|Featured|Start learning/ })
		await expect(badges).toHaveCount(3)
		for (const badge of await badges.all()) {
			expect(await height(badge)).toBe(24)
			await expect(badge).toHaveCSS('font-size', '12px')
			await expect(badge).toHaveCSS('border-radius', '6px')
		}
	})

	test(`#483 教室 ${width}：子章節清單在留言之前`, async ({ page }) => {
		await page.setViewportSize({ width, height: 900 })
		await page.goto(`/classroom/${courseSlug}/${parentSlug}`)
		const main = page.locator('.tw-container')
		const child = main.getByRole('link', { name: '1-1 機身' }).first()
		await expect(child).toBeVisible()
		const comment = page.locator('#comment-app')
		await expect(comment).toBeVisible()
		expect(await top(child)).toBeLessThan(await top(comment))
	})
}
