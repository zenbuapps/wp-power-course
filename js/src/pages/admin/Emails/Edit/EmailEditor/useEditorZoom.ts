import { useLayoutEffect, useState, type CSSProperties } from 'react'

type TEditorLayout = {
	zoom: number
	/** 窄版時左側元件欄寬；null = 不介入，用套件預設的 360px */
	left: number | null
	/** 窄版時右側屬性欄寬；null = 不介入，用套件預設的 350px */
	right: number | null
}

/** 設計基準視窗寬：此寬度（含）以上完全不縮放 */
const DESIGN_VW = 1920

/** 低於此視窗寬就不再靠縮小整個編輯器，改為縮小左右側欄 */
const MIN_VW = 1300

/** 套件預設的側欄寬 */
const LEFT_DEFAULT = 360
const RIGHT_DEFAULT = 350

/** 側欄縮到多窄還能用：元件清單剩一欄、屬性欄的輸入框仍完整 */
const LEFT_MIN = 180
const RIGHT_MIN = 300

/** 中間畫布的最小寬度：信件本體 600px 加左右留白 */
const CANVAS_MIN = 640

/**
 * 郵件編輯器等比例縮放（issue #258、#467）
 *
 * easy-email 的 StandardLayout 是三欄版面：左側元件欄 360px、右側屬性欄 350px
 * 皆為固定寬，中間畫布另有約 640px 的最小寬度，合計需要約 1690px 的版面寬。
 * 視窗窄於約 1610px 時中間畫布會被右側欄蓋掉，信件本體看不到全貌。
 *
 * 這裡不動 easy-email 內部，改讓編輯器「以 1920 視窗的版面尺度排版，再整體
 * 等比例縮小」：
 *
 * - 視窗 >= 1920：zoom = 1，與現況完全相同
 * - 視窗 1300 ~ 1920：zoom = 視窗寬 / 1920（1300 時為 0.6771）
 * - 視窗 < 1300：再縮字會看不清楚，zoom 停在 0.6771，改為先縮右欄、再縮左欄，
 *   讓三欄都留在卡片內。左右欄都到最小值仍放不下時（約 1080 以下）才再縮小 zoom
 *
 * 用 CSS zoom 而非 transform: scale 的理由（皆已於 Chrome 實測）：
 *
 * 1. zoom 會影響 layout box —— 縮放後父層高寬同步收斂；transform 不會，
 *    會殘留未縮放的高度空白與假的橫向捲軸（實測 scrollWidth 1551 vs 1050）
 * 2. zoom 不會成為 position: fixed 子孫的 containing block；transform 會，
 *    arco 的 Modal / Drawer / Trigger 會整組定位錯亂
 * 3. 縮放後 getBoundingClientRect 與滑鼠 clientX / clientY 仍在同一座標系，
 *    easy-email 判定拖放落點的 `mouseY - top <= 0.5 * height` 比值不變，
 *    拖拉行為不受影響
 *
 * 已知副作用：arco 的下拉 / 彈出層 portal 到 document.body，不在縮放範圍內，
 * 會以 100% 尺寸呈現。位置正確、功能正常，僅視覺比例與面板不一致。
 *
 * @return wrapRef   掛在「不縮放」的外層容器上（負責量測可用寬）
 *         className 與 style 掛在「要縮放」的內層容器上，樣式見 styles/email-editor.css
 */
export const useEditorZoom = () => {
	// 用 callback ref 而非 useRef：編輯器包在 Suspense 內，lazy chunk 解析時序
	// 會讓 React 換掉這個 DOM 節點。若用 useRef + 空依賴的 effect，
	// ResizeObserver 會留在已 detach 的舊節點上（clientWidth 恆為 0），
	// 縮放就再也不會套用
	const [wrap, setWrap] = useState<HTMLDivElement | null>(null)

	const [layout, setLayout] = useState<TEditorLayout>({
		zoom: 1,
		left: null,
		right: null,
	})

	useLayoutEffect(() => {
		if (!wrap) {
			return
		}

		const calc = () => {
			// wrap 本身不縮放，clientWidth 即是編輯器可用的實際寬度
			const containerWidth = wrap.clientWidth
			if (!containerWidth) {
				return
			}

			const next = getLayout(window.innerWidth, containerWidth)
			setLayout((prev) =>
				prev.zoom === next.zoom &&
				prev.left === next.left &&
				prev.right === next.right
					? prev
					: next
			)
		}

		calc()

		// 側欄收合等不伴隨 window resize 的版面變動也要重算
		const observer = new ResizeObserver(calc)
		observer.observe(wrap)
		window.addEventListener('resize', calc)

		return () => {
			observer.disconnect()
			window.removeEventListener('resize', calc)
		}
	}, [wrap])

	const isCompact = null !== layout.left
	const style: CSSProperties & Record<`--${string}`, string> = {
		zoom: layout.zoom,
		...(isCompact && {
			'--pc-email-editor-left': `${layout.left}px`,
			'--pc-email-editor-right': `${layout.right}px`,
		}),
	}

	return {
		wrapRef: setWrap,
		className: isCompact ? 'pc-email-editor--compact' : undefined,
		style,
	}
}

/**
 * 依視窗寬與可用寬度算出縮放比例與左右側欄寬
 *
 * @param viewportWidth  視窗寬
 * @param containerWidth 編輯器可用寬度
 */
const getLayout = (
	viewportWidth: number,
	containerWidth: number
): TEditorLayout => {
	if (viewportWidth >= MIN_VW) {
		return {
			zoom: Math.min(viewportWidth / DESIGN_VW, 1),
			left: null,
			right: null,
		}
	}

	const zoom = Math.min(
		MIN_VW / DESIGN_VW,
		containerWidth / (LEFT_MIN + CANVAS_MIN + RIGHT_MIN)
	)
	// 扣掉畫布後，左右側欄可以分到的寬度（換算回縮放前的尺度）
	const sideWidth = containerWidth / zoom - CANVAS_MIN
	const right = Math.min(
		Math.max(sideWidth - LEFT_DEFAULT, RIGHT_MIN),
		RIGHT_DEFAULT
	)
	const left = Math.min(Math.max(sideWidth - right, LEFT_MIN), LEFT_DEFAULT)

	return { zoom, left: Math.floor(left), right: Math.floor(right) }
}
