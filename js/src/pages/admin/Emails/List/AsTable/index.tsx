import { useTable } from '@refinedev/antd'
import { HttpError } from '@refinedev/core'
import { __ } from '@wordpress/i18n'
import {
	Button,
	Card,
	Descriptions,
	DescriptionsProps,
	Table,
	TableProps,
} from 'antd'
import { renderHTML } from 'antd-toolkit'
import { memo } from 'react'

import { TFilterProps } from '@/components/product/ProductTable/types'
import {
	getDefaultPaginationProps,
	defaultTableProps,
} from '@/components/product/ProductTable/utils'
import { useEnv } from '@/hooks'
import useAsColumns from '@/pages/admin/Emails/List/hooks/useAsColumns'
import { TAsRecord } from '@/pages/admin/Emails/types'

/**
 * 展開列：給技術支援看的原始排程資料
 *
 * @param record 排程動作
 */
const renderTechnicalDetails = (record: TAsRecord) => {
	const items: DescriptionsProps['items'] = [
		{
			key: 'id',
			label: __('Schedule ID', 'power-course'),
			children: record.id,
		},
		{
			key: 'hook',
			label: __('Hook name', 'power-course'),
			children: record.hook,
		},
		{
			key: 'args',
			label: __('Arguments', 'power-course'),
			children: (
				<span className="break-all">{JSON.stringify(record.args)}</span>
			),
		},
		{
			key: 'recurrence',
			label: __('Recurrence', 'power-course'),
			children: record.recurrence,
		},
		{
			key: 'claim_id',
			label: 'Claim Id',
			children: record.claim_id,
		},
		{
			key: 'log_entries_local',
			label: __('Original execution log', 'power-course'),
			children: (
				<div className="break-all">{renderHTML(record.log_entries_local)}</div>
			),
		},
	]

	return <Descriptions size="small" column={1} items={items} />
}

/**
 * 「排程作業」列表：Action Scheduler 中的寄信排程
 */
const Main = () => {
	const { SITE_URL } = useEnv()
	const { tableProps } = useTable<TAsRecord, HttpError, TFilterProps>({
		resource: 'emails/scheduled-actions',
		dataProviderName: 'power-email',
		pagination: {
			pageSize: 20,
		},
	})

	const columns = useAsColumns()

	return (
		<Card>
			<div className="mb-4">
				<Button
					href={`${SITE_URL}/wp-admin/admin.php?page=wc-status&tab=action-scheduler&s=power_email_send_`}
					target="_blank"
				>
					{__('View WooCommerce scheduled actions', 'power-course')}
				</Button>
			</div>
			<Table
				{...(defaultTableProps as unknown as TableProps<TAsRecord>)}
				{...tableProps}
				pagination={{
					...tableProps.pagination,
					...getDefaultPaginationProps({
						label: __('Scheduled actions', 'power-course'),
					}),
				}}
				columns={columns}
				scroll={{ x: 1000 }}
				expandable={{ expandedRowRender: renderTechnicalDetails }}
				rowKey={(record) => record.id.toString()}
			/>
		</Card>
	)
}

export default memo(Main)
