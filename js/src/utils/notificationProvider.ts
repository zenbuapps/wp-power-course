import type { NotificationProvider } from '@refinedev/core'
import { notificationProvider as toolkitNotificationProvider } from 'antd-toolkit/refine'

import { translatePowerhouseMessage } from '@/utils/notificationMessages'

/**
 * 沿用 antd-toolkit 的通知樣式，只在送出前替換 Powerhouse 回傳的英文成功訊息
 */
export const notificationProvider: NotificationProvider = {
	...toolkitNotificationProvider,
	open: (params) =>
		toolkitNotificationProvider.open({
			...params,
			message: translatePowerhouseMessage(params.message),
		}),
}
