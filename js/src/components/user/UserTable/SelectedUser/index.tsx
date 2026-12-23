import { __, _n, sprintf } from '@wordpress/i18n'
import { Tooltip, Button } from 'antd'

const SelectedUser = ({
	user_ids,
	onClear,
	onSelected,
}: {
	user_ids: string[]
	onClear?: () => void
	onSelected?: () => void
}) => {
	return (
		<div>
			{!!user_ids.length && (
				<div className="flex gap-x-2 items-center">
					<Tooltip
						title={sprintf(
							// translators: %s: 以逗號分隔的用戶 ID
							__('Included user IDs: %s', 'power-course'),
							user_ids.join(',')
						)}
						className="bg-yellow-100 px-2 py-0.5 whitespace-nowrap rounded-[0.25rem]"
					>
						{sprintf(
							// translators: %d: 已選擇的用戶數
							_n(
								'%d user selected',
								'%d users selected',
								user_ids.length,
								'power-course'
							),
							user_ids.length
						)}
					</Tooltip>
					{onClear && (
						<Button type="link" onClick={onClear}>
							{__('Clear selection', 'power-course')}
						</Button>
					)}

					{onSelected && (
						<Button type="link" onClick={onSelected}>
							{__('Show selected users', 'power-course')}
						</Button>
					)}
				</div>
			)}
			{!user_ids.length && <div className="h-8" />}
		</div>
	)
}

export default SelectedUser
