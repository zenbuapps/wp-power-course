/** 單一個非 ASCII 字元的網址編碼（2～4 個位元組的 UTF-8），例：`%e6%b8%ac` 是「測」 */
const ENCODED_CHAR =
	/%(?:[cd][0-9a-f]%[89ab][0-9a-f]|e[0-9a-f](?:%[89ab][0-9a-f]){2}|f[0-7](?:%[89ab][0-9a-f]){3})/gi

/**
 * 把網址代稱裡的中文編碼還原成原文，只用於顯示（#481）
 *
 * WordPress 存的中文代稱是 `%e6%b8%ac…`，站長看不懂也不好改。
 * 只還原非 ASCII 字元：`%2f` 這類符號與不合法的 `%` 維持原樣，不會拋錯。
 *
 * @param slug 網址代稱或網址
 * @return 可閱讀的文字
 */
export const decodeSlug = (slug?: string | null): string =>
	(slug ?? '').replace(ENCODED_CHAR, (encoded) => {
		try {
			return decodeURIComponent(encoded)
		} catch {
			return encoded
		}
	})

/**
 * 把網址代稱裡的非 ASCII 字元轉成 WordPress 的編碼格式（小寫），用於複製可直接使用的網址（#481）
 *
 * 已經編碼過的內容不會再編碼一次。
 *
 * @param slug 網址代稱或網址
 * @return 編碼後的文字
 */
export const encodeSlug = (slug?: string | null): string =>
	(slug ?? '').replace(/[^\u0000-\u007f]+/g, (text) => {
		try {
			return encodeURIComponent(text).toLowerCase()
		} catch {
			return text
		}
	})
