import { useNavigation } from '@refinedev/core'
import { __ } from '@wordpress/i18n'
import { Table, TableProps, Tag } from 'antd'

import { ProductName } from '@/components/product'
import { EmailRowActions } from '@/pages/admin/Emails/List/Table/EmailRowActions'
import { TEmailListRecord } from '@/pages/admin/Emails/types'
import { getPostStatus } from '@/utils'

const useColumns = () => {
	const { edit } = useNavigation()
	const onClick = (record: TEmailListRecord) => () => {
		edit('emails', record.id)
	}
	const columns: TableProps<TEmailListRecord>['columns'] = [
		Table.SELECTION_COLUMN,
		{
			title: __('Email name', 'power-course'),
			dataIndex: 'name',
			width: 240,
			render: (_name: string, record) => (
				<ProductName<TEmailListRecord>
					record={record}
					hideImage
					onClick={onClick(record)}
				/>
			),
		},

		{
			title: __('Status', 'power-course'),
			width: 88,
			align: 'center',
			dataIndex: 'status',
			render: (status: string) => (
				<Tag color={getPostStatus(status)?.color}>
					{status === 'publish'
						? __('Enabled', 'power-course')
						: __('Disabled', 'power-course')}
				</Tag>
			),
		},
		{
			title: __('Email subject', 'power-course'),
			dataIndex: 'subject',
			// 不設寬度：吃掉剩餘空間
		},

		// {
		// 	title: '發送時機',
		// 	width: 240,
		// 	align: 'center',
		// 	dataIndex: 'condition',
		// 	render: (condition) => (
		// 		<Space.Compact>
		// 			<Input
		// 				className="pointer-events-none"
		// 				value={condition?.trigger_at as string}
		// 			/>
		// 		</Space.Compact>
		// 	),
		// },
		{
			title: __('Last modified', 'power-course'),
			align: 'right',
			dataIndex: 'date_modified',
			width: 160,
		},
		{
			title: __('Actions', 'power-course'),
			dataIndex: '_actions',
			key: '_actions',
			width: 120,
			align: 'center',
			render: (_, record) => <EmailRowActions record={record} />,
		},
	]

	// 表頭一律單行，與課程通行證列表一致。
	// 勾選欄不能複製：antd 以物件本身辨識 SELECTION_COLUMN，複製後會多出一個空白欄。
	return columns.map((column) =>
		column === Table.SELECTION_COLUMN
			? column
			: {
					...column,
					onHeaderCell: () => ({ style: { whiteSpace: 'nowrap' } }),
				}
	)
}

export default useColumns
