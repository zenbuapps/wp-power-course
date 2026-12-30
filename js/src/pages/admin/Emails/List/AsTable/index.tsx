import { useTable } from '@refinedev/antd'
import { HttpError } from '@refinedev/core'
import { __ } from '@wordpress/i18n'
import { Button, Table, TableProps, Card } from 'antd'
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
 * TODO Action Scheduler 紀錄
 * 之後再實作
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
				rowKey={(record) => record.id.toString()}
			/>
		</Card>
	)
}

export default memo(Main)
