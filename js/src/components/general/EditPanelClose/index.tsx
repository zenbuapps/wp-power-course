import { CloseOutlined } from '@ant-design/icons'
import { __ } from '@wordpress/i18n'
import { Button, Modal } from 'antd'
import { memo } from 'react'

type TEditPanelCloseProps = {
	/** 有還沒儲存的修改時，關閉前先確認 */
	isDirty: boolean
	onClose: () => void
}

/**
 * 編輯面板標題列的關閉鈕（#466）
 *
 * 單欄時面板排在清單下方，關閉後回到原本的清單位置。
 * 左右並排時清單一直看得到，由 CSS 隱藏（styles/edit-panel.css）。
 */
const EditPanelCloseComponent = ({
	isDirty,
	onClose,
}: TEditPanelCloseProps) => {
	const label = __('Close and return to the list', 'power-course')

	const handleClick = () => {
		if (!isDirty) {
			onClose()
			return
		}
		Modal.confirm({
			title: __('Discard unsaved changes?', 'power-course'),
			content: __(
				'Changes you have not saved will be lost if you close now.',
				'power-course'
			),
			okText: __('Discard changes', 'power-course'),
			cancelText: __('Keep editing', 'power-course'),
			okButtonProps: { danger: true },
			onOk: onClose,
		})
	}

	return (
		<Button
			className="pc-edit-panel-close"
			type="text"
			icon={<CloseOutlined />}
			aria-label={label}
			title={label}
			onClick={handleClick}
		/>
	)
}

export const EditPanelClose = memo(EditPanelCloseComponent)
