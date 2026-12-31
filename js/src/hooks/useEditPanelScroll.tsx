import { useCallback, useEffect, useRef, useState } from 'react'

/** 小於 1280px 時清單與編輯面板為單欄（與 styles/edit-panel.css 的斷點相同） */
const SINGLE_COLUMN_QUERY = '(max-width: 1279.98px)'

/** 面板上緣與黏著列之間留的空隙（px） */
const GAP = 16

const isSingleColumn = () => window.matchMedia(SINGLE_COLUMN_QUERY).matches

/** 捲到面板時，要讓出的頂端高度：黏在頂端的頁籤列下緣 */
const getStickyOffset = (panel: HTMLElement): number => {
	const nav = panel
		.closest('.sticky-tabs-nav')
		?.querySelector<HTMLElement>('.ant-tabs-nav')
	if (!nav) return GAP
	return (parseFloat(getComputedStyle(nav).top) || 0) + nav.offsetHeight + GAP
}

/**
 * 「清單＋編輯面板」單欄時的捲動（#466）
 *
 * 單欄時面板排在整份清單下方，點了項目後要捲過去才看得到；關閉後回到原本的清單位置。
 * 左右並排時不捲動。
 *
 * - `panelRef`：掛在面板外層
 * - `scrollToPanel()`：使用者點清單項目時呼叫（重複點同一個項目也會再捲一次）
 * - `scrollBackToList()`：關閉面板時呼叫
 */
export const useEditPanelScroll = () => {
	const panelRef = useRef<HTMLDivElement>(null)
	const listScrollY = useRef(0)
	const [requestCount, setRequestCount] = useState(0)

	// 等面板渲染完才量得到位置，所以放在 effect 執行
	useEffect(() => {
		const panel = panelRef.current
		if (!requestCount || !panel) return
		listScrollY.current = window.scrollY
		if (!isSingleColumn()) return

		const reduceMotion = window.matchMedia(
			'(prefers-reduced-motion: reduce)'
		).matches
		window.scrollTo({
			top:
				panel.getBoundingClientRect().top +
				window.scrollY -
				getStickyOffset(panel),
			behavior: reduceMotion ? 'auto' : 'smooth',
		})
	}, [requestCount])

	const scrollToPanel = useCallback(
		() => setRequestCount((count) => count + 1),
		[]
	)

	const scrollBackToList = useCallback(() => {
		if (!isSingleColumn()) return
		// 等面板卸載後再捲，避免頁面高度改變影響位置
		requestAnimationFrame(() => window.scrollTo({ top: listScrollY.current }))
	}, [])

	return { panelRef, scrollToPanel, scrollBackToList }
}
