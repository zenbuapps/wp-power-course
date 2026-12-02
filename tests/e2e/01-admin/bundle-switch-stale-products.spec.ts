/**
 * 切換銷售方案後商品清單殘留（Issue #309）E2E
 *
 * 根因：方案編輯器的 jotai atom 是全域 store、初始化 effect 只依賴 isFetching，
 * 「只含當前課程」的方案不發查詢、命中 react-query 快取時也不 refetch，
 * 於是切換方案 / 課程後商品區沿用上一筆，儲存時把錯的
 * pbp_product_ids / pbp_product_quantities / bind_course_ids 寫進新方案。
 *
 * 本檔涵蓋：
 * 1. 同課程：組合方案 → 只含當前課程的方案
 * 2. 跨課程：A 的組合方案 → 回列表 → B 的單一方案（同一個 page，SPA 狀態保留）
 * 3. 快取命中：組合1 → 組合2 → 回組合1
 * 4. 上述每個情境切換後按儲存，以 REST 斷言三個欄位與建立時一致
 * 5. 商品資料未就緒時顯示載入骨架、儲存按鈕 disabled
 */

import { test, expect, type Page } from '@playwright/test'

import { navigateToAdmin, clickTab } from '../helpers/admin-page'
import { setupApiFromBrowser, type ApiClient } from '../helpers/api-client'

type TBundleRecord = {
	id: string
	name: string
	pbp_product_ids: string[]
	pbp_product_quantities: Record<string, number>
	bind_courses_data?: { id: number | string }[]
}

type TBundleDef = {
	key: string
	courseKey: 'A' | 'B'
	name: string
	productKeys: ('A' | 'B' | 'C' | 'D')[]
	quantities: Partial<Record<'A' | 'B' | 'C' | 'D', number>>
}

const SUFFIX = `${Date.now()}`.slice(-6)

const BUNDLE_DEFS: TBundleDef[] = [
	{
		key: 'A_combo1',
		courseKey: 'A',
		name: `E2E309 A 組合一 ${SUFFIX}`,
		productKeys: ['A', 'C'],
		quantities: { A: 1, C: 2 },
	},
	{
		key: 'A_combo2',
		courseKey: 'A',
		name: `E2E309 A 組合二 ${SUFFIX}`,
		productKeys: ['A', 'D'],
		quantities: { A: 1, D: 3 },
	},
	{
		key: 'A_single',
		courseKey: 'A',
		name: `E2E309 A 單一 ${SUFFIX}`,
		productKeys: ['A'],
		quantities: { A: 1 },
	},
	{
		key: 'B_single',
		courseKey: 'B',
		name: `E2E309 B 單一 ${SUFFIX}`,
		productKeys: ['B'],
		quantities: { B: 1 },
	},
]

const SAVE_BUTTON_NAME = /儲存銷售方案|Save bundle/

test.describe('Issue #309 切換銷售方案後商品清單不殘留', () => {
	test.use({ storageState: '.auth/admin.json', actionTimeout: 45_000 })
	test.describe.configure({ mode: 'serial', timeout: 240_000 })

	const courseIds: Record<'A' | 'B' | 'C' | 'D', number> = {
		A: 0,
		B: 0,
		C: 0,
		D: 0,
	}
	const bundleIds: Record<string, number> = {}

	/** 期望值：建立時寫入的資料 */
	function expected(def: TBundleDef) {
		const productIds = def.productKeys.map((k) => String(courseIds[k]))
		const quantities = Object.fromEntries(
			Object.entries(def.quantities).map(([k, q]) => [
				String(courseIds[k as 'A']),
				q,
			]),
		)
		const ownCourseId = String(courseIds[def.courseKey])
		const bind = productIds.includes(ownCourseId) ? [ownCourseId] : []
		return { productIds, quantities, bind }
	}

	function def(key: string): TBundleDef {
		const found = BUNDLE_DEFS.find((d) => d.key === key)
		if (!found) throw new Error(`unknown bundle ${key}`)
		return found
	}

	async function createPublishedCourse(
		api: ApiClient,
		name: string,
		price: string,
	): Promise<number> {
		const resp = await api.pcPostForm('courses', {
			name,
			type: 'simple',
			status: 'publish',
			regular_price: price,
			course_schedule: '0',
			editor: 'power-editor',
		})
		const id = Number((resp.data as { data?: { id?: string } })?.data?.id)
		expect(id, `課程建立失敗：${JSON.stringify(resp.data)}`).toBeGreaterThan(0)
		return id
	}

	async function getBundle(
		api: ApiClient,
		d: TBundleDef,
	): Promise<TBundleRecord | undefined> {
		const resp = await api.pcGet<TBundleRecord[]>('bundle_products', {
			meta_key: 'link_course_ids',
			meta_value: String(courseIds[d.courseKey]),
		})
		const list = Array.isArray(resp.data) ? resp.data : []
		return list.find((b) => String(b.id) === String(bundleIds[d.key]))
	}

	/** 以 REST 斷言方案的三個欄位與建立時一致 */
	async function expectBundleUnchanged(api: ApiClient, d: TBundleDef) {
		const record = await getBundle(api, d)
		expect(record, `應能取得方案 ${d.name}`).toBeTruthy()
		const exp = expected(d)
		expect(record?.pbp_product_ids.map(String)).toEqual(exp.productIds)
		const q = Object.fromEntries(
			Object.entries(record?.pbp_product_quantities ?? {}).map(([k, v]) => [
				String(k),
				Number(v),
			]),
		)
		expect(q).toEqual(exp.quantities)
		expect((record?.bind_courses_data ?? []).map((c) => String(c.id))).toEqual(
			exp.bind,
		)
	}

	async function openCourseBundlesTab(page: Page, courseKey: 'A' | 'B') {
		await navigateToAdmin(page, `/courses/edit/${courseIds[courseKey]}`)
		await clickTab(page, '銷售方案')
	}

	/** 點選左側方案並等待右側編輯器換成該方案 */
	async function selectBundle(page: Page, d: TBundleDef) {
		await page
			.locator('.ant-typography')
			.filter({ hasText: d.name })
			.first()
			.click()
		await expect(
			page
				.locator('.ant-page-header-heading-title, .ant-card-head-title')
				.filter({ hasText: d.name }),
		).toBeVisible()
	}

	/** 等商品區初始化完成，並斷言商品與數量恰為該方案的內容 */
	async function expectProductArea(page: Page, d: TBundleDef) {
		const exp = expected(d)
		const items = page.getByTestId('bundle-product-item')
		await expect(page.getByTestId('bundle-products-loading')).toHaveCount(0, {
			timeout: 60_000,
		})
		await expect(items).toHaveCount(exp.productIds.length)
		const ids = await items.evaluateAll((els) =>
			els.map((el) => el.getAttribute('data-product-id')),
		)
		expect(ids).toEqual(exp.productIds)
		for (const [pid, qty] of Object.entries(exp.quantities)) {
			await expect(
				page
					.locator(`[data-testid="bundle-product-item"][data-product-id="${pid}"]`)
					.locator('input'),
			).toHaveValue(String(qty))
		}
	}

	async function saveBundle(page: Page, d: TBundleDef) {
		const saveBtn = page.getByRole('button', { name: SAVE_BUTTON_NAME })
		await expect(saveBtn).toBeEnabled()
		const respPromise = page.waitForResponse(
			(r) =>
				r.request().method() === 'POST' &&
				r.url().includes(`/bundle_products/${bundleIds[d.key]}`),
			{ timeout: 90_000 },
		)
		await saveBtn.click()
		const resp = await respPromise
		expect(resp.status()).toBe(200)
	}

	test.beforeAll(async ({ browser }) => {
		test.setTimeout(240_000)
		const { api, dispose } = await setupApiFromBrowser(browser)
		try {
			courseIds.A = await createPublishedCourse(api, `E2E309 課程 A ${SUFFIX}`, '1000')
			courseIds.B = await createPublishedCourse(api, `E2E309 課程 B ${SUFFIX}`, '800')
			courseIds.C = await createPublishedCourse(api, `E2E309 課程 C ${SUFFIX}`, '500')
			courseIds.D = await createPublishedCourse(api, `E2E309 課程 D ${SUFFIX}`, '300')

			for (const d of BUNDLE_DEFS) {
				const exp = expected(d)
				const resp = await api.pcPostForm('bundle_products', {
					name: d.name,
					status: 'publish',
					bundle_type: 'bundle',
					link_course_ids: [courseIds[d.courseKey]],
					pbp_product_ids: exp.productIds,
					bind_course_ids: exp.bind,
					pbp_product_quantities: JSON.stringify(exp.quantities),
				})
				const id = Number((resp.data as { data?: { id?: string } })?.data?.id)
				expect(id, `方案建立失敗：${JSON.stringify(resp.data)}`).toBeGreaterThan(0)
				bundleIds[d.key] = id
			}
		} finally {
			await dispose()
		}
	})

	test.afterAll(async ({ browser }) => {
		test.setTimeout(240_000)
		const { api, dispose } = await setupApiFromBrowser(browser)
		try {
			// 刪除課程會連帶清除其銷售方案
			const ids = Object.values(courseIds).filter(Boolean)
			if (ids.length) {
				await api.deleteCourses(ids)
			}
		} finally {
			await dispose()
		}
	})

	test('同課程：組合方案 → 只含當前課程的方案，商品區只剩當前課程且儲存不寫錯', async ({
		page,
		browser,
	}) => {
		await openCourseBundlesTab(page, 'A')

		await selectBundle(page, def('A_combo1'))
		await expectProductArea(page, def('A_combo1'))

		await selectBundle(page, def('A_single'))
		await expectProductArea(page, def('A_single'))

		await saveBundle(page, def('A_single'))

		const { api, dispose } = await setupApiFromBrowser(browser)
		try {
			await expectBundleUnchanged(api, def('A_single'))
		} finally {
			await dispose()
		}
	})

	test('跨課程：A 組合方案 → 回列表 → B 單一方案，不殘留 A 的商品、不清空 B 的綁定', async ({
		page,
		browser,
	}) => {
		await openCourseBundlesTab(page, 'A')
		// 比照 issue 回報的操作：先看過同課程其他方案，再停在組合方案
		await selectBundle(page, def('A_single'))
		await expectProductArea(page, def('A_single'))
		await selectBundle(page, def('A_combo1'))
		await expectProductArea(page, def('A_combo1'))

		// 同一個 page 以 hash 導航，保留 SPA 狀態（重現 issue 的操作路徑）
		await page.evaluate(() => {
			window.location.hash = '#/courses'
		})
		// 必須等課程列表真的渲染（課程編輯頁卸載），否則只是同一個 Edit 路由換參數，
		// 不會走到 issue 回報的「回列表再進另一門課」路徑
		await page.waitForURL((url) => /^#\/courses(\?.*)?$/.test(url.hash))
		await expect(page.locator('.ant-table-row').first()).toBeVisible({
			timeout: 60_000,
		})
		await page.evaluate((id) => {
			window.location.hash = `#/courses/edit/${id}`
		}, courseIds.B)
		await clickTab(page, '銷售方案')

		await selectBundle(page, def('B_single'))
		await expectProductArea(page, def('B_single'))
		// 當前課程已在方案中，不應出現「新增目前課程」提示
		await expect(page.getByText(/新增目前課程|Add current course/)).toHaveCount(0)

		await saveBundle(page, def('B_single'))

		const { api, dispose } = await setupApiFromBrowser(browser)
		try {
			await expectBundleUnchanged(api, def('B_single'))
		} finally {
			await dispose()
		}
	})

	test('快取命中：組合1 → 組合2 → 回組合1，商品與數量回到組合1且儲存不寫錯', async ({
		page,
		browser,
	}) => {
		await openCourseBundlesTab(page, 'A')

		await selectBundle(page, def('A_combo1'))
		await expectProductArea(page, def('A_combo1'))

		await selectBundle(page, def('A_combo2'))
		await expectProductArea(page, def('A_combo2'))

		await selectBundle(page, def('A_combo1'))
		await expectProductArea(page, def('A_combo1'))

		await saveBundle(page, def('A_combo1'))

		const { api, dispose } = await setupApiFromBrowser(browser)
		try {
			await expectBundleUnchanged(api, def('A_combo1'))
			await expectBundleUnchanged(api, def('A_combo2'))
		} finally {
			await dispose()
		}
	})

	test('資料未就緒時顯示載入骨架並鎖定儲存', async ({ page }) => {
		// 攔住「方案內其他商品」的查詢，模擬慢速回應
		let release: () => void = () => undefined
		const gate = new Promise<void>((resolve) => {
			release = resolve
		})
		await page.route(
			(url) =>
				url.pathname.includes('/wp-json/power-course/products') &&
				url.search.includes('include'),
			async (route) => {
				await gate
				await route.continue()
			},
		)

		await openCourseBundlesTab(page, 'A')
		await selectBundle(page, def('A_combo1'))

		await expect(page.getByTestId('bundle-products-loading').first()).toBeVisible()
		await expect(page.getByTestId('bundle-product-item')).toHaveCount(0)
		await expect(page.getByRole('button', { name: SAVE_BUTTON_NAME })).toBeDisabled()

		release()

		await expectProductArea(page, def('A_combo1'))
		await expect(page.getByRole('button', { name: SAVE_BUTTON_NAME })).toBeEnabled()
	})
})
