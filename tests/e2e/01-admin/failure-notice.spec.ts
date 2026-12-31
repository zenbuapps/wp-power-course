/**
 * 後台操作失敗時只跳一則通知，標題寫明哪個操作失敗，下方是後端原因。
 *
 * 失敗一律以 page.route 模擬，被測的寫入不會送到站台；
 * beforeAll 只建立本檔自己的課程、學員、公告、通行證、信件與 Token。
 */
import { test, expect, type Locator, type Page, type Route } from '@playwright/test'
import { clickTab, navigateToAdmin, waitForTableLoaded } from '../helpers/admin-page'
import { ApiClient, setupApiFromBrowser } from '../helpers/api-client'

const REASON = '後端原因：資料庫忙碌中'
const STAMP = String(Date.now()).slice(-7)
const COURSE = `失敗通知測試課 ${STAMP}`
const STUDENT = `failnotice${STAMP}`
const TOKEN = `failnotice-${STAMP}`

const id = { course: 0, student: 0, pass: 0, email: 0, token: 0 }
let api: ApiClient
let dispose: () => Promise<void>

/** 遞迴取出回應中的第一個 id */
const pickId = (body: unknown): number => {
	const data = body as { id?: number | string; data?: unknown }
	if (data?.id) {
		return Number(data.id)
	}
	if (Array.isArray(data?.data)) {
		return Number(data.data[0]?.id ?? data.data[0])
	}
	return data?.data ? pickId(data.data) : 0
}

test.beforeAll(async ({ browser }) => {
	test.setTimeout(180_000)
	;({ api, dispose } = await setupApiFromBrowser(browser))
	const { courseId, chapterIds } = await api.createCourseWithChapters(COURSE, '100', [
		{ name: '測試章節甲', slug: `failnotice-a-${STAMP}` },
		{ name: '測試章節乙', slug: `failnotice-b-${STAMP}` },
	])
	id.course = courseId
	for (const [index, title] of ['作業甲', '作業乙'].entries()) {
		await api.pcPost('assignments', { chapter_id: chapterIds[0], title, allow_text: 'yes', menu_order: index })
	}
	id.student = await api.ensureUser(STUDENT, `${STUDENT}@example.com`, 'Test1234!', ['subscriber'])
	await api.grantCourseAccess(id.student, id.course)
	for (const title of ['公告甲', '公告乙']) {
		const { data } = await api.pcPostForm('announcements', {
			post_title: title,
			post_status: 'publish',
			parent_course_id: id.course,
		})
		if ('公告乙' === title) {
			await api.pcDelete(`announcements/${pickId(data)}`)
		}
	}
	id.pass = pickId(
		(await api.pcPost('access-passes', { name: `失敗通知通行證 ${STAMP}`, scope_type: 'all', limit_type: 'unlimited' })).data,
	)
	await api.pcPost(`access-passes/${id.pass}/grant`, { user_ids: [id.student] })
	id.email = await api.createEmailTemplate()
	id.token = pickId((await api.pcPost('mcp/tokens', { name: TOKEN })).data)
})

test.afterAll(async () => {
	if (id.token) await api.pcDelete(`mcp/tokens/${id.token}`)
	if (id.email) await api.deleteEmailTemplate(id.email)
	if (id.course) await api.deleteCourses([id.course])
	await dispose?.()
})

test.afterEach(({ page }) => page.unrouteAll({ behavior: 'ignoreErrors' }))

type TFailure = (route: Route) => Promise<void>

const withReason: TFailure = (route) =>
	route.fulfill({ status: 500, json: { code: 'mock', message: REASON } })

/** 讓符合的請求失敗；GET 預設放行，除非操作本身就是 GET */
const mockFailure = (page: Page, url: RegExp, failure: TFailure, isGet = false) =>
	page.route(url, (route) =>
		('GET' === route.request().method()) === isGet ? failure(route) : route.fallback(),
	)

const NOTICE = '.ant-notification-notice, .ant-message-notice'

/** 只有一則通知，且全文與預期相同；「儲存中…」也必須已關閉 */
async function expectOnlyNotice(page: Page, lines: string[]): Promise<void> {
	await expect(
		page.locator('.ant-notification-notice, .ant-message-error').first(),
	).toBeVisible({ timeout: 15_000 })
	// 第二則通知與「儲存中…」的關閉動畫都在這段時間內出現或結束
	await page.waitForTimeout(600)
	const texts = await page.locator(NOTICE).allInnerTexts()
	expect(texts.map((text) => text.split('\n').map((line) => line.trim()).filter(Boolean))).toEqual([lines])
}

const button = (scope: Page | Locator, name: RegExp) =>
	scope.getByRole('button', { name }).locator('visible=true')
const confirmPopup = (page: Page) =>
	page.locator('.ant-popconfirm:visible .ant-popconfirm-buttons button').last().click()
/** 列表操作欄「⋯」選單裡的動作，點了會開確認視窗（#494） */
const openRowMenuAction = async (page: Page, row: Locator, name: string) => {
	await button(row, /更多操作/).click()
	await page.locator('.ant-dropdown:visible').getByText(name).click()
}
const confirmModal = (page: Page) =>
	page.locator('.ant-modal-confirm:visible .ant-modal-confirm-btns button').last().click()
const rowOf = (scope: Page | Locator, text: string) =>
	scope.locator('.ant-table-row').filter({ hasText: text }).first()
const activeTab = (page: Page) => page.locator('.ant-tabs-tabpane-active').first()

async function openCourseTab(page: Page, tab: string): Promise<void> {
	await navigateToAdmin(page, `/courses/edit/${id.course}`)
	await clickTab(page, tab)
	await page.waitForTimeout(1500)
}

async function searchStudent(page: Page, scope: Page | Locator = page): Promise<void> {
	const search = scope.locator('input#search').locator('visible=true').first()
	await search.fill(STUDENT)
	await search.press('Enter')
	await expect(scope.locator('.ant-table-tbody .ant-table-row')).toHaveCount(1, { timeout: 15_000 })
	await expect(rowOf(scope, STUDENT)).toBeVisible()
}

async function checkStudent(page: Page): Promise<void> {
	await navigateToAdmin(page, '/students')
	await waitForTableLoaded(page)
	await searchStudent(page)
	await rowOf(page, STUDENT).locator('input[type=checkbox]').check()
}

async function pickCourse(page: Page, scope: Locator): Promise<void> {
	const select = scope.locator('.ant-select').first()
	await select.click()
	await select.locator('input').fill(COURSE)
	await page.locator('.ant-select-dropdown:visible .ant-select-item-option').filter({ hasText: COURSE }).first().click()
	await page.keyboard.press('Escape')
}

/** 商品頁勾選第一個商品，並讓它看起來已綁定測試課程 */
async function checkProduct(page: Page): Promise<void> {
	await page.route(/power-course\/products\?/, async (route) => {
		const response = await route.fetch()
		const json = await response.json()
		return route.fulfill({
			response,
			json: json.map((product: Record<string, unknown>) => ({
				...product,
				children: undefined,
				bind_courses_data: [{ id: String(id.course), name: COURSE, limit_type: 'unlimited' }],
			})),
		})
	})
	await navigateToAdmin(page, '/products')
	await waitForTableLoaded(page)
	await page.locator('.ant-table-row input[type=checkbox]').first().check()
}

const selectCommonCourse = (page: Page, scope: Page | Locator = page) =>
	scope.locator('.ant-tag.cursor-pointer:visible').filter({ hasText: COURSE }).first().click()

/** 勾選商品後從底部批次列開啟視窗（#442） */
async function openProductModal(page: Page, name: RegExp): Promise<Locator> {
	await checkProduct(page)
	await button(page.locator('.pc-floating-batch-bar'), name).click()
	const modal = page.locator('.ant-modal:visible')
	await expect(modal).toBeVisible()
	return modal
}

async function checkTeacher(page: Page): Promise<void> {
	await navigateToAdmin(page, '/teachers')
	await waitForTableLoaded(page)
	await page.locator('.ant-table-row input[type=checkbox]').first().check()
}

async function openAiTab(page: Page): Promise<Locator> {
	await navigateToAdmin(page, '/settings')
	await clickTab(page, 'AI')
	await expect(rowOf(page, TOKEN)).toBeVisible({ timeout: 15_000 })
	return activeTab(page)
}

/** 把第一列的拖曳把手拉到第二列下方 */
async function dragFirstBelowSecond(page: Page, scope: Locator): Promise<void> {
	const handles = scope.locator('.ant-editor-sortable-tree-node-handle, [class*="node-handle"]').locator('visible=true')
	await expect(handles.nth(1)).toBeVisible()
	const from = (await handles.nth(0).boundingBox())!
	const to = (await handles.nth(1).boundingBox())!
	const x = from.x + from.width / 2
	await page.mouse.move(x, from.y + from.height / 2)
	await page.mouse.down()
	await page.mouse.move(x, from.y + from.height, { steps: 5 })
	await page.mouse.move(x, to.y + to.height, { steps: 15 })
	await page.waitForTimeout(300)
	await page.mouse.up()
}

async function openAnnouncementForm(page: Page, opener: Locator): Promise<Locator> {
	await opener.click()
	const drawer = page.locator('.ant-drawer-open').last()
	await expect(drawer.locator('input').first()).toBeVisible()
	await page.waitForTimeout(500)
	await drawer.locator('input').first().fill('公告標題')
	return drawer
}

type TOperation = {
	name: string
	/** 失敗通知標題 */
	title: string
	url: RegExp
	isGet?: boolean
	/** 開到可以按下操作按鈕的狀態 */
	open: (page: Page) => Promise<unknown>
	act: (page: Page) => Promise<unknown>
}

const operations: TOperation[] = [
	{
		name: '刪除課程',
		title: '刪除課程失敗',
		url: /power-course\/courses/,
		open: async (page) => {
			await navigateToAdmin(page, '/courses')
			await waitForTableLoaded(page)
			await rowOf(page, COURSE).locator('input[type=checkbox]').check()
			await button(page, /刪\s?除/).last().click()
			const modal = page.locator('.ant-modal:visible')
			await modal.locator('input').fill((await modal.locator('b.italic').innerText()).trim())
		},
		act: (page) => page.locator('.ant-modal:visible .ant-modal-footer .ant-btn-dangerous').click(),
	},
	{
		name: '批次修改商品綁定期限',
		title: '批次修改到期日失敗',
		url: /products\/update-bound-courses/,
		open: async (page) => {
			await selectCommonCourse(page, await openProductModal(page, /修改到期日/))
		},
		act: (page) => button(page.locator('.ant-modal:visible'), /修改到期日/).click(),
	},
	{
		name: '解除綁定',
		title: '解除綁定失敗',
		url: /products\/unbind-courses/,
		open: async (page) => {
			const modal = await openProductModal(page, /解除綁定/)
			await selectCommonCourse(page, modal)
			await button(modal, /解除綁定/).click()
		},
		act: confirmPopup,
	},
	{
		name: '綁定課程',
		title: '綁定課程失敗',
		url: /products\/bind-courses/,
		open: async (page) => {
			const modal = await openProductModal(page, /綁定其他課程/)
			await pickCourse(page, modal.locator('.ant-space-compact').filter({ has: page.locator('.ant-select') }).last())
		},
		act: (page) => button(page.locator('.ant-modal:visible'), /綁定其他課程/).click(),
	},
	{
		name: '開通課程',
		title: '新增學員失敗',
		url: /courses\/add-students/,
		open: async (page) => {
			await checkStudent(page)
			await button(page, /新增其他課程/).click()
			await pickCourse(page, page.locator('.ant-modal:visible'))
		},
		act: (page) => page.locator('.ant-modal:visible .ant-btn-primary').click(),
	},
	{
		name: '批次修改到期日',
		title: '批次修改到期日失敗',
		url: /courses\/update-students/,
		open: async (page) => {
			await checkStudent(page)
			await button(page, /修改到期日/).click()
			await selectCommonCourse(page, page.locator('.ant-modal:visible'))
		},
		act: (page) => page.locator('.ant-modal:visible .ant-btn-primary').click(),
	},
	{
		name: '移除課程權限',
		title: '移除學員失敗',
		url: /courses\/remove-students/,
		open: async (page) => {
			await checkStudent(page)
			await button(page, /移除課程/).click()
			const modal = page.locator('.ant-modal:visible')
			await selectCommonCourse(page, modal)
			await button(modal, /移除課程/).click()
		},
		act: confirmPopup,
	},
	{
		name: '取得匯出數量',
		title: '取得匯出筆數失敗',
		url: /students\/export-count/,
		isGet: true,
		open: async (page) => {
			await navigateToAdmin(page, '/students')
			await waitForTableLoaded(page)
		},
		act: (page) => button(page, /匯出學員為 CSV/).click(),
	},
	{
		name: '儲存學員資料',
		title: '儲存學員資料失敗',
		url: /power-course\/users\/\d+/,
		open: async (page) => {
			await navigateToAdmin(page, '/students')
			await waitForTableLoaded(page)
			await searchStudent(page)
			await rowOf(page, STUDENT).locator('p.cursor-pointer').first().click()
			const modal = page.locator('.student-edit-modal')
			await expect(modal.getByText(STUDENT).first()).toBeVisible({ timeout: 15_000 })
			await button(modal, /編輯用戶/).click()
		},
		act: (page) => button(page.locator('.student-edit-modal'), /儲\s?存/).click(),
	},
	{
		name: '加入學員到課程',
		title: '加入學員到本課程失敗',
		url: /courses\/add-students/,
		open: async (page) => {
			await openCourseTab(page, '學員')
			await button(page, /選擇學員|選取學員|加入.*學員|新增學員/).first().click()
			const modal = page.locator('.ant-modal:visible')
			await modal.locator('.ant-table-row input[type=checkbox]').first().check({ timeout: 15_000 })
		},
		act: (page) => button(page.locator('.ant-modal:visible'), /位學員|學員到本課程|學員至本課程/).first().click(),
	},
	{
		name: '修改觀看期限',
		title: '更新觀看時間限制失敗',
		url: /courses\/update-students/,
		open: async (page) => {
			await openCourseTab(page, '學員')
			await rowOf(activeTab(page), STUDENT).locator('input[type=checkbox]').check()
		},
		act: (page) => button(activeTab(page), /更新.*(期限|時間)|修改觀看/).last().click(),
	},
	{
		name: '移除學員',
		title: '移除學員失敗',
		url: /courses\/remove-students/,
		open: async (page) => {
			await openCourseTab(page, '學員')
			await rowOf(activeTab(page), STUDENT).locator('input[type=checkbox]').check()
			await activeTab(page).locator('.ant-btn-dangerous:visible').filter({ hasText: /移除/ }).first().click()
		},
		act: confirmPopup,
	},
	{
		name: '章節排序',
		title: '儲存排序失敗',
		url: /chapters\/sort/,
		open: (page) => openCourseTab(page, '章節管理'),
		act: (page) => dragFirstBelowSecond(page, page.locator('.pc-sortable-chapters')),
	},
	{
		name: '作業排序',
		title: '儲存排序失敗',
		url: /assignments\/sort/,
		open: async (page) => {
			await openCourseTab(page, '章節管理')
			await page.getByText('測試章節甲', { exact: true }).click()
			await expect(page.locator('.pc-assignment-list-item')).toHaveCount(2, { timeout: 15_000 })
			await page.locator('.pc-assignment-sortable').scrollIntoViewIfNeeded()
		},
		act: (page) => dragFirstBelowSecond(page, page.locator('.pc-assignment-sortable')),
	},
	{
		name: '單筆刪除章節',
		title: '刪除章節失敗',
		url: /chapters\/sort/,
		open: async (page) => {
			await openCourseTab(page, '章節管理')
			await page.locator('.pc-chapter-row__actions .ant-btn-dangerous').first().click()
		},
		act: confirmPopup,
	},
	{
		name: '新增公告',
		title: '建立公告失敗',
		url: /power-course\/announcements/,
		open: async (page) => {
			await openCourseTab(page, '課程公告')
			await openAnnouncementForm(page, button(page, /新增公告/).first())
		},
		act: (page) => button(page.locator('.ant-drawer-open').last(), /發\s?[佈布]/).last().click(),
	},
	{
		name: '更新公告',
		title: '更新公告失敗',
		url: /power-course\/announcements/,
		open: async (page) => {
			await openCourseTab(page, '課程公告')
			await openAnnouncementForm(page, button(rowOf(activeTab(page), '公告甲'), /編\s?輯/))
		},
		act: (page) => page.locator('.ant-drawer-open').last().locator('.ant-btn-primary').last().click(),
	},
	{
		name: '刪除公告',
		title: '刪除公告失敗',
		url: /power-course\/announcements/,
		open: async (page) => {
			await openCourseTab(page, '課程公告')
			await openRowMenuAction(page, rowOf(activeTab(page), '公告甲'), '刪除')
		},
		act: confirmModal,
	},
	{
		name: '還原公告',
		title: '還原公告失敗',
		url: /announcements\/\d+\/restore/,
		open: async (page) => {
			await openCourseTab(page, '課程公告')
			await button(rowOf(activeTab(page), '公告乙'), /還\s?原/).click()
		},
		act: confirmModal,
	},
	{
		name: '切換課程類型',
		title: '切換課程類型失敗',
		url: /power-course\/courses\/\d+/,
		open: async (page) => {
			await navigateToAdmin(page, `/courses/edit/${id.course}`)
			await page.locator('.ant-segmented-item').filter({ hasText: '外部平台課程' }).click()
		},
		act: (page) => page.locator('.ant-modal:visible .ant-modal-footer button').last().click(),
	},
	{
		name: '寄送密碼重設連結',
		title: '傳送密碼重設連結失敗',
		url: /users\/resetpassword/,
		open: checkTeacher,
		act: (page) => button(page, /批次傳送密碼重設連結/).click(),
	},
	{
		name: '移除講師身分',
		title: '移除講師身分失敗',
		url: /users\/remove-teachers/,
		open: async (page) => {
			await checkTeacher(page)
			await button(page, /移除講師/).first().click()
			const modal = page.locator('.ant-modal:visible')
			await modal.locator('input').fill((await modal.locator('p.font-mono').innerText()).trim())
		},
		act: (page) => page.locator('.ant-modal:visible .ant-modal-footer .ant-btn-dangerous').click(),
	},
	{
		name: '發放通行證',
		title: '發放通行證失敗',
		url: /access-passes\/\d+\/grant/,
		open: async (page) => {
			await navigateToAdmin(page, `/access-passes/edit/${id.pass}`)
			await clickTab(page, '持有')
			await button(page, /發放/).first().click()
			await page.locator('.ant-modal:visible .ant-table-row input[type=checkbox]').first().check({ timeout: 15_000 })
		},
		act: (page) => page.locator('.ant-modal:visible .ant-modal-footer .ant-btn-primary').click(),
	},
	{
		name: '撤銷通行證',
		title: '撤銷通行證失敗',
		url: /access-passes\/\d+\/revoke/,
		open: async (page) => {
			await navigateToAdmin(page, `/access-passes/edit/${id.pass}`)
			await clickTab(page, '持有')
			await button(rowOf(page, STUDENT), /撤\s?銷/).click()
		},
		act: confirmPopup,
	},
	{
		name: '立即寄信',
		title: '寄送信件失敗',
		url: /emails\/send-now/,
		open: (page) => openEmailSend(page, true),
		act: (page) => button(page, /立即寄送/).click(),
	},
	{
		name: '排程寄信',
		title: '排程信件失敗',
		url: /emails\/send-schedule/,
		open: async (page) => {
			await openEmailSend(page, false)
			const picker = page.locator('.ant-picker').locator('visible=true').last()
			await picker.click()
			await picker.locator('input').fill('2099-01-01 10:00')
			await page.locator('.ant-picker-dropdown:visible .ant-picker-ok button').click()
		},
		act: (page) => button(page, /排程/).last().click(),
	},
	{
		name: '儲存設定',
		title: '儲存設定失敗',
		url: /power-course\/settings/,
		open: (page) => navigateToAdmin(page, '/settings'),
		act: (page) => button(page, /儲\s?存/).first().click(),
	},
	{
		name: '儲存 MCP 設定',
		title: '儲存 MCP 設定失敗',
		url: /mcp\/settings/,
		open: async (page) => {
			const tab = await openAiTab(page)
			await tab.locator('.ant-switch, input[type=checkbox]').first().click()
			const popup = page.locator('.ant-popconfirm:visible, .ant-modal:visible')
			await page.waitForTimeout(500)
			if (await popup.count()) {
				await popup.locator('button').last().click()
			}
		},
		// 儲存鈕只剩頁首一顆（#438）
		act: (page) => button(page, /儲\s?存/).click(),
	},
	{
		name: '建立 Token',
		title: '建立 Token 失敗',
		url: /mcp\/tokens/,
		open: async (page) => {
			const tab = await openAiTab(page)
			await button(tab, /建立.*Token|新增.*Token/i).first().click()
			await page.locator('.ant-modal:visible input').first().fill('測試')
		},
		act: (page) => page.locator('.ant-modal:visible .ant-modal-footer .ant-btn-primary').click(),
	},
	{
		name: '查看 Token',
		title: '載入 Token 失敗',
		url: /mcp\/tokens\/\d+\/reveal/,
		isGet: true,
		open: openAiTab,
		act: (page) => button(rowOf(page, TOKEN), /檢\s?視|查\s?看/).click(),
	},
	{
		name: '撤銷 Token',
		title: '撤銷 Token 失敗',
		url: /mcp\/tokens\/\d+/,
		open: async (page) => {
			await openAiTab(page)
			await openRowMenuAction(page, rowOf(page, TOKEN), '撤銷')
		},
		act: confirmModal,
	},
]

async function openEmailSend(page: Page, pickUser: boolean): Promise<void> {
	// 手動寄信的開關在 Powerhouse 設定，這裡只讓畫面看起來已開啟
	await page.route(/power-email\/emails\/options/, async (route) => {
		const response = await route.fetch()
		const json = await response.json()
		return route.fulfill({
			response,
			json: { ...json, enable_manual_send_email: 'yes' },
		})
	})
	await navigateToAdmin(page, `/emails/edit/${id.email}`)
	await clickTab(page, '手動寄送給特定用戶')
	if (!pickUser) {
		return
	}
	await button(page, /選擇要寄送的用戶/).click()
	const modal = page.locator('.ant-modal:visible')
	await modal.locator('.ant-table-row input[type=checkbox]').first().check({ timeout: 15_000 })
	await modal.locator('.ant-modal-close').click()
	await expect(modal).toHaveCount(0)
}

test.describe('操作失敗只跳一則通知並帶出後端原因', () => {
	for (const { name, title, url, isGet, open, act } of operations) {
		test(name, async ({ page }) => {
			await open(page)
			await mockFailure(page, url, withReason, isGet)
			await act(page)
			await expectOnlyNotice(page, [title, REASON])
		})
	}
})

const failures: { name: string; failure: TFailure; description?: string }[] = [
	{ name: '網路中斷', failure: (route) => route.abort('failed') },
	{ name: '500 且沒有原因', failure: (route) => route.fulfill({ status: 500, body: '<html>Server Error</html>' }) },
	{
		name: 'WordPress 嚴重錯誤',
		failure: (route) =>
			route.fulfill({
				status: 500,
				json: { code: 'internal_server_error', message: '<p>這個網站發生嚴重錯誤。</p><p><a href="#">進一步了解</a></p>' },
			}),
		description: '這個網站發生嚴重錯誤。 進一步了解',
	},
	{
		name: '403 沒有權限',
		failure: (route) => route.fulfill({ status: 403, json: { code: 'rest_forbidden', message: '很抱歉，你沒有執行這項操作的權限。' } }),
		description: '很抱歉，你沒有執行這項操作的權限。',
	},
	{
		name: '400 驗證錯誤',
		failure: (route) => route.fulfill({ status: 400, json: { code: 'rest_invalid_param', message: '無效的參數: ids' } }),
		description: '無效的參數: ids',
	},
]

test.describe('各種失敗原因都有通知，且不顯示英文技術訊息', () => {
	const picked = operations.filter(({ name }) => ['儲存設定', '刪除課程', '新增公告'].includes(name))
	for (const { name, title, url, open, act } of picked) {
		for (const { name: cause, failure, description } of failures) {
			test(`${name}：${cause}`, async ({ page }) => {
				// 403 時 antd-toolkit 會另外跳瀏覽器確認框，按取消留在原頁
				page.on('dialog', (dialog) => dialog.dismiss())
				await open(page)
				await mockFailure(page, url, failure)
				await act(page)
				const fallback = '刪除課程' === name ? ['糟糕，發生錯誤，請再試一次'] : []
				await expectOnlyNotice(page, [title, ...(description ? [description] : fallback)])
			})
		}
	}

	test('請求途中切換頁面，仍會看到失敗通知', async ({ page }) => {
		await navigateToAdmin(page, '/settings')
		await mockFailure(page, /power-course\/settings/, async (route) => {
			await new Promise((resolve) => setTimeout(resolve, 2000))
			await withReason(route)
		})
		await button(page, /儲\s?存/).first().click()
		await page.evaluate(() => {
			window.location.hash = '#/courses'
		})
		await expectOnlyNotice(page, ['儲存設定失敗', REASON])
	})

	test('公告標題未填：欄位下方提示保留，不跳通知', async ({ page }) => {
		await openCourseTab(page, '課程公告')
		await button(page, /新增公告/).first().click()
		const drawer = page.locator('.ant-drawer-open').last()
		await button(drawer, /發\s?[佈布]/).last().click()
		await expect(drawer.locator('.ant-form-item-explain-error').first()).toBeVisible()
		await expect(page.locator(NOTICE)).toHaveCount(0)
	})
})
