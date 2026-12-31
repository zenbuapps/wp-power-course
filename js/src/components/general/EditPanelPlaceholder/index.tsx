import { Empty } from 'antd'
import { memo } from 'react'

/**
 * 「清單＋編輯面板」還沒選項目時，右欄顯示的提示（#495）
 *
 * 只在左右並排時顯示，單欄時由 CSS 隱藏（styles/edit-panel.css）。
 */
const EditPanelPlaceholderComponent = ({ text }: { text: string }) => (
	<div className="pc-edit-panel-placeholder">
		<Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={text} />
	</div>
)

export const EditPanelPlaceholder = memo(EditPanelPlaceholderComponent)
