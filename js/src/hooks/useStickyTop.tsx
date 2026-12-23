import { CSSProperties, useEffect, useState } from 'react'

/**
 * 頁內黏著列（sticky）要讓出的頂端高度（px）
 *
 * 後台 SPA 上方有兩種固定在頂端的列：
 * 1. Powerhouse 的深色頂列（`tw-fixed top-0 h-8`），只在寬螢幕顯示，
 *    顯示時 body 會有等高的 padding-top，所以直接讀 body 的 padding-top。
 * 2. 窄螢幕的選單列（帶 `data-pc-sticky-header` 屬性），存在時加上它的高度。
 *
 * 兩者都會隨視窗寬度出現 / 消失，所以 resize 時重算。
 */
export const useStickyTop = (): number => {
	const [top, setTop] = useState(0)

	useEffect(() => {
		const calc = () => {
			const bodyPaddingTop =
				parseFloat(getComputedStyle(document.body).paddingTop) || 0
			const header = document.querySelector<HTMLElement>(
				'[data-pc-sticky-header]'
			)
			setTop(bodyPaddingTop + (header?.offsetHeight ?? 0))
		}
		calc()
		window.addEventListener('resize', calc)
		return () => window.removeEventListener('resize', calc)
	}, [])

	return top
}

/**
 * 給 `.sticky-tabs-nav` 外框用的 inline style：以 CSS 變數 `--pc-sticky-top` 傳入黏著高度，
 * 由 `styles/sticky-tabs-offset.css` 套到頁籤列（#343）
 */
export const useStickyTopStyle = (): CSSProperties =>
	({ '--pc-sticky-top': `${useStickyTop()}px` }) as CSSProperties
