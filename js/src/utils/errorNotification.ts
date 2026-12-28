import type { HttpError, OpenNotificationParams } from '@refinedev/core'
import { message } from 'antd'

/** axios 自己產生的英文技術訊息：沒有拿到後端回應，或後端沒有給原因 */
const TECHNICAL_MESSAGES = [
	/^Network Error$/i,
	/^timeout (of \d+ms )?exceeded$/i,
	/^Request failed with status code \d+$/i,
	/^Request aborted$/i,
	/^canceled$/i,
]

/**
 * 取出後端給的失敗原因
 *
 * dataProvider 會把後端的 message 放在 error.message；後端沒給時放的是 axios 的英文技術訊息，視為沒有原因。
 * WordPress 發生嚴重錯誤時 message 帶有 HTML，這裡只留文字。
 *
 * @param error Refine 傳入的錯誤
 * @return 原因；沒有時為空字串
 */
const getErrorReason = (error?: Pick<HttpError, 'message'>): string => {
	const raw: unknown = error?.message
	if (typeof raw !== 'string') {
		return ''
	}
	const html = raw.replace(/<(?=[a-z/])/gi, ' <')
	const text = new DOMParser().parseFromString(html, 'text/html').body
		.textContent
	const reason = (text ?? '').replace(/\s+/g, ' ').trim()

	return TECHNICAL_MESSAGES.some((pattern) => pattern.test(reason))
		? ''
		: reason
}

type TOptions = {
	/** 同一操作連續失敗時更新同一則通知，不會越疊越多 */
	key: string
	/** 後端沒有給原因時，標題下方顯示的說明；省略時只顯示標題 */
	fallback?: string
	/** 失敗時要一併關閉的「儲存中…」message key */
	loadingKey?: string
}

/**
 * 產生 Refine 的 errorNotification：每次失敗只留一則，標題寫明哪個操作失敗，下方是後端原因。
 *
 * 不要另外在 onError 呼叫 message.error，否則會跳兩則。放在 errorNotification 而不是 onError，
 * 是因為 mutate() 的 onError 在元件卸載（關掉視窗、切換頁面）後不會執行，使用者就看不到失敗。
 *
 * @param title   已翻譯的標題，例如「儲存設定失敗」
 * @param options 見 TOptions
 */
export const getErrorNotification =
	(title: string, { key, fallback, loadingKey }: TOptions) =>
	(error?: Pick<HttpError, 'message'>): OpenNotificationParams => {
		if (loadingKey) {
			message.destroy(loadingKey)
		}
		const reason = getErrorReason(error)

		return {
			key,
			type: 'error',
			message: title,
			// 後端原因與標題相同時不重複顯示
			description: (reason === title ? '' : reason) || fallback,
		}
	}
