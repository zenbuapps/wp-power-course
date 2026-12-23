import { DeleteOutlined, EditOutlined, StopOutlined } from '@ant-design/icons'
import { useNavigation } from '@refinedev/core'
import { __ } from '@wordpress/i18n'
import { Modal } from 'antd'
import { memo } from 'react'

import { RowActions } from '@/components/general'
import { useDisableAccessPass } from '@/pages/admin/AccessPasses/List/components/DisableButton'
import { TAccessPassRecord } from '@/pages/admin/AccessPasses/types'

type TAccessPassRowActionsProps = {
	record: TAccessPassRecord
	/** 點刪除：開啟既有的刪除影響提示 Modal（即確認框） */
	onDelete: (record: TAccessPassRecord) => void
}

/**
 * 課程通行證列表操作欄（#344）
 *
 * 外露「編輯」；「⋯」選單內放「停用」（先確認）與紅字「刪除」（開刪除確認 Modal）。
 */
const AccessPassRowActionsComponent = ({
	record,
	onDelete,
}: TAccessPassRowActionsProps) => {
	const { edit } = useNavigation()
	const { handleDisable, isLoading, isDisabled } = useDisableAccessPass(record)

	const confirmDisable = () => {
		Modal.confirm({
			title: __('Disable this access pass?', 'power-course'),
			content: __(
				'It cannot be attached to new products after disabling. Purchased users keep their access.',
				'power-course'
			),
			okText: __('Confirm', 'power-course'),
			cancelText: __('Cancel', 'power-course'),
			onOk: handleDisable,
		})
	}

	return (
		<RowActions
			actions={[
				{
					key: 'edit',
					label: __('Edit', 'power-course'),
					icon: <EditOutlined />,
					onClick: () => edit('access-passes', record.id),
				},
			]}
			menuActions={[
				{
					key: 'disable',
					label: isDisabled
						? __('Already disabled', 'power-course')
						: __('Disable', 'power-course'),
					icon: <StopOutlined />,
					disabled: isDisabled || isLoading,
					onClick: confirmDisable,
				},
				{
					key: 'delete',
					label: __('Delete', 'power-course'),
					icon: <DeleteOutlined />,
					danger: true,
					onClick: () => onDelete(record),
				},
			]}
		/>
	)
}

export const AccessPassRowActions = memo(AccessPassRowActionsComponent)
