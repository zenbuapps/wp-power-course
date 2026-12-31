import { DeleteOutlined, EditOutlined, UndoOutlined } from '@ant-design/icons'
import { __ } from '@wordpress/i18n'
import { Modal } from 'antd'
import { memo } from 'react'

import { RowActions } from '@/components/general'

import { TAnnouncement } from './types'

type TAnnouncementRowActionsProps = {
	record: TAnnouncement
	onEdit: (record: TAnnouncement) => void
	/** force 為 true 時永久刪除，否則移到回收桶 */
	onDelete: (record: TAnnouncement, force: boolean) => void
	onRestore: (record: TAnnouncement) => void
}

/**
 * 課程公告列表操作欄（#494）
 *
 * 外露「編輯」（回收桶內改為「還原」）；「⋯」選單內放紅字「刪除」。
 * 還原與刪除都先確認。
 */
const AnnouncementRowActionsComponent = ({
	record,
	onEdit,
	onDelete,
	onRestore,
}: TAnnouncementRowActionsProps) => {
	const isTrashed = record.post_status === 'trash'

	const confirmRestore = () => {
		Modal.confirm({
			title: __('Restore this announcement?', 'power-course'),
			content: record.post_title,
			okText: __('Restore', 'power-course'),
			cancelText: __('Cancel', 'power-course'),
			onOk: () => onRestore(record),
		})
	}

	const confirmDelete = () => {
		Modal.confirm({
			title: isTrashed
				? __('Permanently delete this announcement?', 'power-course')
				: __('Move this announcement to trash?', 'power-course'),
			content: isTrashed ? (
				<>
					<div>{record.post_title}</div>
					<div className="mt-2">
						{__(
							'This announcement cannot be recovered after deletion.',
							'power-course'
						)}
					</div>
				</>
			) : (
				record.post_title
			),
			okText: __('Confirm delete', 'power-course'),
			cancelText: __('Cancel', 'power-course'),
			okButtonProps: { danger: true },
			onOk: () => onDelete(record, isTrashed),
		})
	}

	return (
		<RowActions
			actions={[
				isTrashed
					? {
							key: 'restore',
							label: __('Restore', 'power-course'),
							icon: <UndoOutlined />,
							onClick: confirmRestore,
						}
					: {
							key: 'edit',
							label: __('Edit', 'power-course'),
							icon: <EditOutlined />,
							onClick: () => onEdit(record),
						},
			]}
			menuActions={[
				{
					key: 'delete',
					label: isTrashed
						? __('Delete permanently', 'power-course')
						: __('Delete', 'power-course'),
					icon: <DeleteOutlined />,
					danger: true,
					onClick: confirmDelete,
				},
			]}
		/>
	)
}

export const AnnouncementRowActions = memo(AnnouncementRowActionsComponent)
