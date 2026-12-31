import { useSyncExternalStore } from 'react'

/** 這個寬度（含）以下放不下三欄編輯器，改為提示使用電腦 */
const PHONE_QUERY = '(max-width: 768px)'

const subscribe = (onChange: () => void) => {
	const mediaQuery = window.matchMedia(PHONE_QUERY)
	mediaQuery.addEventListener('change', onChange)
	return () => mediaQuery.removeEventListener('change', onChange)
}

const getSnapshot = () => window.matchMedia(PHONE_QUERY).matches

/**
 * 目前視窗是否為手機寬度
 *
 * 不用 useWindowSize：它第一次 render 沒有寬度，編輯器會先掛載、白白下載套件才換成提示。
 */
export const useIsPhone = () => useSyncExternalStore(subscribe, getSnapshot)
