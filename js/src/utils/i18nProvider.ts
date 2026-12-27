import type { I18nProvider } from '@refinedev/core'
import { __ } from '@wordpress/i18n'

import { getNotificationMessage } from '@/utils/notificationMessages'

/**
 * Refine 內建字串 key → 本外掛翻譯的對照表。
 *
 * 只收錄需要翻譯的 key（目前是麵包屑的 action 名稱）；新增 / 儲存 / 刪除的
 * 成功與失敗通知（`notifications.*`）依資源組成，見 notificationMessages.ts。
 * 不在表內的 key 由 translate 回傳 undefined，Refine 會退回原本的 defaultMessage，
 * 因此其他 Refine 預設文字的顯示與未掛 i18nProvider 時完全相同。
 *
 * 用函式包起來，確保每次取值時 `__()` 讀到的是已注入的 locale data。
 */
const getRefineTranslations = (): Record<string, string> => ({
	'actions.list': __('List', 'power-course'),
	'actions.create': __('Create', 'power-course'),
	'actions.edit': __('Edit', 'power-course'),
	'actions.show': __('View', 'power-course'),
	'actions.clone': __('Duplicate', 'power-course'),
})

/**
 * Refine i18nProvider：讓 Refine 元件（麵包屑、操作結果通知等）的固定字串走 `@wordpress/i18n`。
 */
export const i18nProvider: I18nProvider = {
	// 回傳 undefined 時 Refine useTranslate 會 fallback 到 defaultMessage
	translate: (key: string, options?: { resource?: string }) =>
		getRefineTranslations()[key] ??
		getNotificationMessage(key, options?.resource),
	changeLocale: () => Promise.resolve(),
	getLocale: () => document.documentElement.lang || 'en',
}
