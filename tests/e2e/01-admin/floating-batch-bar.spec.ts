/**
 * 浮動批次列（#347）
 *
 * 課程、信件、學員列表：沒勾選時不顯示任何批次按鈕 / 表單；
 * 勾選後從視窗底部浮出批次列，出現 / 消失都不推擠表格。
 */

import { test, expect, type Page } from '@playwright/test'
import {
	navigateToAdmin,
	waitForProTableLoaded,
} from '../helpers/admin-page'

const BAR = '.pc-floating-batch-bar'

/** 表格第一列的 top（px） */
async function firstRowTop(page: Page): Promise<number> {
	const box = await page
		.locator('.ant-table-tbody tr.ant-table-row')
		.first()
		.boundingBox()
	return Math.round(box?.y ?? -1)
}

/** 勾選第一個可勾選的列 */
async function checkFirstRow(page: Page): Promise<void> {
	await page
		.locator(
			'.ant-table-tbody tr.ant-table-row .ant-checkbox-wrapper:not(.ant-checkbox-wrapper-disabled)',
		)
		.first()
		.click()
}

/** 共用流程：未勾選無批次列 → 勾選後浮出且表格不位移 → 清除選取後消失 */
async function assertBarLifecycle(page: Page): Promise<void> {
	await expect(page.locator(BAR)).toHaveCount(0)
	const before = await firstRowTop(page)

	await checkFirstRow(page)
	const bar = page.locator(BAR)
	await expect(bar).toBeVisible()
	await expect(bar).toContainText(/已選 1 筆|1 selected/)
	expect(await firstRowTop(page)).toBe(before)

	// 批次列固定在視窗底部
	const box = await bar.getByRole('toolbar').boundingBox()
	const viewport = page.viewportSize()
	expect(box).not.toBeNull()
	expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(
		viewport?.height ?? 0,
	)

	await bar.getByRole('button', { name: /清除選取|Clear selection/ }).click()
	await expect(page.locator(BAR)).toHaveCount(0)
	expect(await firstRowTop(page)).toBe(before)
}

test.describe('浮動批次列 #347', () => {
	test.use({ storageState: '.auth/admin.json' })

	test('課程列表：勾選後才出現批次列，刪除為紅字', async ({ page }) => {
		await navigateToAdmin(page, '/courses')
		await waitForProTableLoaded(page)
		test.skip(
			(await page.locator('.ant-table-tbody tr.ant-table-row').count()) === 0,
			'沒有課程可勾選',
		)
		await expect(
			page.getByRole('button', { name: /批次刪除課程|Bulk delete courses/ }),
		).toHaveCount(0)

		await assertBarLifecycle(page)

		await checkFirstRow(page)
		const del = page
			.locator(BAR)
			.getByRole('button', { name: /刪除|Delete/ })
		await expect(del).toHaveClass(/ant-btn-dangerous/)
		await del.click()
		// 沿用原本的確認密語 Modal，按鈕在輸入前不可按
		const modal = page.locator('.ant-modal-content')
		await expect(modal).toBeVisible()
		await expect(
			modal.locator('.ant-modal-footer .ant-btn-dangerous'),
		).toBeDisabled()
		await modal.locator('.ant-modal-footer .ant-btn').first().click()
	})

	test('信件列表：勾選後才出現批次列', async ({ page }) => {
		await navigateToAdmin(page, '/emails')
		await waitForProTableLoaded(page)
		test.skip(
			(await page.locator('.ant-table-tbody tr.ant-table-row').count()) === 0,
			'沒有信件可勾選',
		)
		await expect(
			page.getByRole('button', { name: /批次刪除信件|Bulk delete emails/ }),
		).toHaveCount(0)

		await assertBarLifecycle(page)
	})

	test('學員：批次操作改為批次列按鈕＋Modal，CSV 上傳在頁首', async ({
		page,
	}) => {
		await navigateToAdmin(page, '/students')
		await waitForProTableLoaded(page)

		// CSV 上傳不依賴勾選，位於頁首
		const csv = page
			.locator('.ant-page-header')
			.getByRole('button', {
				name: /CSV 批次上傳學員權限|Batch upload student access via CSV/,
			})
		await expect(csv).toBeVisible()

		test.skip(
			(await page.locator('.ant-table-tbody tr.ant-table-row').count()) === 0,
			'沒有學員可勾選',
		)
		// 未勾選時沒有「加入其他課程」等批次表單
		await expect(
			page.getByRole('button', { name: /加入其他課程|Add other courses/ }),
		).toHaveCount(0)

		await assertBarLifecycle(page)

		await checkFirstRow(page)
		await page
			.locator(BAR)
			.getByRole('button', { name: /加入其他課程|Add other courses/ })
			.click()
		const modal = page.locator('.ant-modal-content')
		await expect(modal).toBeVisible()
		await expect(modal.locator('.ant-select')).toBeVisible()
		await expect(modal.locator('.ant-picker')).toBeVisible()
	})
})
