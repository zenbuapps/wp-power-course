/**
 * 測試目標：「我的課程」卡片顯示「繼續上課：{章節名稱}」（Issue #419）
 * 對應原始碼：inc/templates/components/card/available.php
 * 策略：實際打開第二章留下觀看紀錄，再到「我的課程」驗證卡片文字、連結目的地與三種寬度的版面
 *
 * 註：本檔原本斷言「繼續觀看 {章節名} MM:SS」按鈕，該按鈕從未輸出到卡片上（一直是紅燈），
 * #419 定案的文案是「繼續上課：{章節名稱}」、不含秒數，改以此為準。
 */

import { test, expect } from '@playwright/test'
import { setupApiFromBrowser } from '../helpers/api-client.js'
import {
	loadFrontendTestData,
	loginAs,
	type FrontendTestData,
} from '../helpers/frontend-setup.js'
import { FRONTEND_COURSE, WP_ADMIN } from '../fixtures/test-data.js'

let td: FrontendTestData

test.beforeAll(async ({ browser }) => {
	td = loadFrontendTestData()
	// 確保 admin 有課程存取權
	const { api, dispose } = await setupApiFromBrowser(browser)
	try {
		await api.grantCourseAccess(1, td.courseId)
	} finally {
		await dispose()
	}
})

test.describe('我的課程卡片 — 繼續上課', () => {
	test('顯示上次觀看的章節，點擊後進入同一章節，各寬度不跑版', async ({
		page,
	}) => {
		const chapter = FRONTEND_COURSE.chapters[1]

		await loginAs(page, WP_ADMIN.username, WP_ADMIN.password)
		// 進入教室頁會記錄上次觀看章節（last_visit_info）
		await page.goto(`/classroom/${td.chapterSlugs[1]}/`, {
			waitUntil: 'domcontentloaded',
		})
		await page.goto('/my-account/courses/', { waitUntil: 'domcontentloaded' })

		// 同一門課會同時出現在「全部 / 已開始」兩個頁籤，只看目前可見的那張
		const card = page
			.locator('.pc-course-card:visible')
			.filter({ hasText: FRONTEND_COURSE.name })
			.first()
		const continueLink = card.locator('.pc-course-card__continue')

		await expect(continueLink).toHaveText(`繼續上課：${chapter.name}`)
		// 與封面連結的目的地一致，沒有改變卡片既有行為
		expect(await continueLink.getAttribute('href')).toBe(
			await card.locator('a').first().getAttribute('href'),
		)

		for (const width of [1440, 768, 390]) {
			await page.setViewportSize({ width, height: 900 })
			const box = await continueLink.boundingBox()
			const cardBox = await card.boundingBox()
			expect(box && cardBox, `${width}px 應取得版面尺寸`).toBeTruthy()
			expect(box!.width, `${width}px 文字不得超出卡片`).toBeLessThanOrEqual(
				cardBox!.width + 1,
			)
			expect(box!.height, `${width}px 應維持單行`).toBeLessThan(24)
		}

		await continueLink.click()
		await expect(page).toHaveURL(new RegExp(td.chapterSlugs[1]))
	})
})
