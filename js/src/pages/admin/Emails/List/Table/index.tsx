import { useTable } from '@refinedev/antd'
import { HttpError } from '@refinedev/core'
import { Table, TableProps, Card } from 'antd'
import { useRowSelection } from 'antd-toolkit'
import { memo } from 'react'

import { FloatingBatchBar } from '@/components/general'
import { TFilterProps } from '@/components/product/ProductTable/types'
import {
	getDefaultPaginationProps,
	defaultTableProps,
} from '@/components/product/ProductTable/utils'
import useColumns from '@/pages/admin/Emails/List/hooks/useColumns'
import { TEmailListRecord } from '@/pages/admin/Emails/types'

import DeleteButton from './DeleteButton'
const Main = () => {
	const { tableProps } = useTable<TEmailListRecord, HttpError, TFilterProps>({
		resource: 'emails',
		dataProviderName: 'power-email',
	})

	const { rowSelection, selectedRowKeys, setSelectedRowKeys } =
		useRowSelection<TEmailListRecord>()

	const columns = useColumns()

	return (
		<Card>
			<Table
				{...(defaultTableProps as unknown as TableProps<TEmailListRecord>)}
				{...tableProps}
				pagination={{
					...tableProps.pagination,
					...getDefaultPaginationProps({ label: 'Email' }),
				}}
				rowSelection={rowSelection}
				columns={columns}
				rowKey={(record) => record.id.toString()}
				// 窄螢幕改為橫捲，欄位與「⋯」不被壓扁；1100 寬時內容區約 800px，不會出現橫捲
				scroll={{ x: 780 }}
			/>
			{/* 勾選後才浮出的批次列（#347） */}
			<FloatingBatchBar
				selectedCount={selectedRowKeys.length}
				onClear={() => setSelectedRowKeys([])}
			>
				<DeleteButton
					selectedRowKeys={selectedRowKeys}
					setSelectedRowKeys={setSelectedRowKeys}
				/>
			</FloatingBatchBar>
		</Card>
	)
}

export default memo(Main)
