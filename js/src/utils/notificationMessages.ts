import { __ } from '@wordpress/i18n'

/** 單一資源的操作結果訊息；只列後台實際會用到的操作，缺的走 getGenericMessages() */
type TOperationMessages = {
	createSuccess?: string
	createError?: string
	editSuccess?: string
	editError?: string
	deleteSuccess?: string
	deleteError?: string
}

/**
 * 各資源的操作結果訊息，key 為 Refine 傳入的資源單數名稱（resource name 去掉複數）。
 *
 * 新增 resource 時在這裡補一筆即可，頁面不需要各自帶 successNotification。
 * 需要更具體的文字（例如帶 ID 列表）時，頁面自帶的 successNotification / errorNotification 仍優先。
 */
const getResourceMessages = (): Record<string, TOperationMessages> => ({
	course: {
		createSuccess: __('Course added', 'power-course'),
		createError: __('Failed to add course', 'power-course'),
		editSuccess: __('Course saved', 'power-course'),
		editError: __('Failed to save course', 'power-course'),
	},
	chapter: {
		createError: __('Failed to add chapter', 'power-course'),
		editSuccess: __('Chapter saved', 'power-course'),
		editError: __('Failed to save chapter', 'power-course'),
	},
	bundle_product: {
		createSuccess: __('Bundle added', 'power-course'),
		createError: __('Failed to add bundle', 'power-course'),
		editSuccess: __('Bundle saved', 'power-course'),
		editError: __('Failed to save bundle', 'power-course'),
		deleteSuccess: __('Bundle deleted', 'power-course'),
		deleteError: __('Failed to delete bundle', 'power-course'),
	},
	product: {
		editSuccess: __('Product saved', 'power-course'),
		editError: __('Failed to save product', 'power-course'),
	},
	'access-pass': {
		createSuccess: __('Access pass added', 'power-course'),
		createError: __('Failed to add access pass', 'power-course'),
		editSuccess: __('Access pass saved', 'power-course'),
		editError: __('Failed to save access pass', 'power-course'),
	},
	email: {
		createSuccess: __('Email added', 'power-course'),
		createError: __('Failed to add email', 'power-course'),
		editSuccess: __('Email saved', 'power-course'),
		editError: __('Failed to save email', 'power-course'),
	},
	// users 資源的新增 / 編輯只用在講師頁（學員編輯走 useCustomMutation，有自己的訊息）
	user: {
		createSuccess: __('Instructor added', 'power-course'),
		createError: __('Failed to add instructor', 'power-course'),
		editSuccess: __('Instructor saved', 'power-course'),
		editError: __('Failed to save instructor', 'power-course'),
	},
	'contact-remark': {
		createSuccess: __('Note added', 'power-course'),
		createError: __('Failed to add note', 'power-course'),
		deleteSuccess: __('Note deleted', 'power-course'),
		deleteError: __('Failed to delete note', 'power-course'),
	},
	announcement: {
		createError: __('Failed to create announcement', 'power-course'),
		editError: __('Failed to update announcement', 'power-course'),
		deleteError: __('Failed to delete announcement', 'power-course'),
	},
	// antd-toolkit 的 Bunny 媒體庫，resource 為 `{library_id}/videos`
	video: {
		deleteSuccess: __('Video deleted', 'power-course'),
		deleteError: __('Failed to delete video', 'power-course'),
	},
})

/** 對照表沒有列到的資源所使用的訊息，避免把資源代號顯示給使用者 */
const getGenericMessages = (): Required<TOperationMessages> => ({
	createSuccess: __('Added successfully', 'power-course'),
	createError: __('Failed to add', 'power-course'),
	editSuccess: __('Saved successfully', 'power-course'),
	editError: __('Failed to save', 'power-course'),
	deleteSuccess: __('Deleted successfully', 'power-course'),
	deleteError: __('Failed to delete', 'power-course'),
})

/**
 * Refine 內建通知的 key → 本外掛翻譯。
 *
 * 失敗通知的具體原因由 Refine 放在 description（err.message），不經過這裡，會原樣保留。
 *
 * @param key      Refine 的翻譯 key，例如 `notifications.editSuccess`
 * @param resource Refine 帶入的資源單數名稱，例如 `course`、`bundle_product`
 * @return 訊息文字；不是操作結果通知時回傳 undefined
 */
export const getNotificationMessage = (
	key: string,
	resource = ''
): string | undefined => {
	if ('notifications.error' === key) {
		return __('Operation failed', 'power-course')
	}

	// 標題已說明結果，不需要再多一行「Success」（空字串時 antd 不會渲染 description）
	if ('notifications.success' === key) {
		return ''
	}

	const operation = key.replace(
		'notifications.',
		''
	) as keyof TOperationMessages
	const generic = getGenericMessages()[operation]
	if (!generic) {
		return undefined
	}

	const resourceName = resource.split('/').pop() ?? ''
	return getResourceMessages()[resourceName]?.[operation] ?? generic
}

/**
 * 由 antd-toolkit 直接顯示的 Powerhouse API 回應訊息 → 本外掛翻譯。
 *
 * WordPress 媒體庫是 antd-toolkit 的元件，成功時直接顯示 Powerhouse 回傳的英文 message，
 * 沒有 prop 可以覆寫，只能在通知送出前替換。只比對完整相同的字串，其餘訊息原樣顯示。
 */
const getPowerhouseMessages = (): Record<string, string> => ({
	'update post success': __('Media file saved', 'power-course'),
	'delete post success': __('Media file deleted', 'power-course'),
	'delete post data success': __('Media file deleted', 'power-course'),
})

/**
 * 替換 Powerhouse 回傳的英文成功訊息
 *
 * @param text 通知文字
 * @return 對照到的翻譯；沒有對照時原樣回傳
 */
export const translatePowerhouseMessage = (text: string): string =>
	getPowerhouseMessages()[text] ?? text
