import { useTable } from '@refinedev/antd'
import { HttpError } from '@refinedev/core'
import { __ } from '@wordpress/i18n'
import { Table, FormInstance, Spin, TableProps, Card } from 'antd'
import { useRowSelection } from 'antd-toolkit'
import { FilterTags } from 'antd-toolkit/refine'
import { memo } from 'react'

import { FloatingBatchBar } from '@/components/general'
import Filter, {
	initialFilteredValues,
} from '@/components/product/ProductTable/Filter'
import { TFilterProps } from '@/components/product/ProductTable/types'
import {
	onSearch,
	keyLabelMapper,
	getDefaultPaginationProps,
	defaultTableProps,
} from '@/components/product/ProductTable/utils'
import useColumns from '@/pages/admin/Courses/List/hooks/useColumns'
import useValueLabelMapper from '@/pages/admin/Courses/List/hooks/useValueLabelMapper'
import { TCourseBaseRecord } from '@/pages/admin/Courses/List/types'
import { getInitialFilters, getIsVariation } from '@/utils'

import DeleteButton from './DeleteButton'
import { StatusTabs, STATUS_TAB_ALL } from './StatusTabs'

const Main = () => {
	const { tableProps, searchFormProps, filters } = useTable<
		TCourseBaseRecord,
		HttpError,
		TFilterProps
	>({
		resource: 'courses',
		dataProviderName: 'power-course',
		onSearch,
		pagination: {
			pageSize: 20,
		},
		filters: {
			initial: getInitialFilters(initialFilteredValues),
			// Issue #364：課程列表固定只查課程商品（篩選卡不再顯示「是否為課程商品」）
			permanent: [
				{
					field: 'is_course',
					operator: 'eq',
					value: 'yes',
				},
			],
		},
	})

	const { valueLabelMapper } = useValueLabelMapper()

	/** 點狀態頁籤：寫進篩選表單的 status 再送出，與篩選卡其他條件疊加（#355） */
	const handleStatusTabChange = (key: string) => {
		const form = searchFormProps?.form
		form?.setFieldValue('status', STATUS_TAB_ALL === key ? [] : [key])
		form?.submit()
	}

	const { rowSelection, selectedRowKeys, setSelectedRowKeys } =
		useRowSelection<TCourseBaseRecord>({
			getCheckboxProps: (record) => {
				const isVariation = getIsVariation(record?.type)
				return {
					disabled: isVariation,
					className: isVariation ? 'tw-hidden' : '',
				}
			},
		})

	const columns = useColumns()

	return (
		<Spin spinning={tableProps?.loading as boolean}>
			<Card title={__('Filter', 'power-course')} className="mb-4">
				<Filter
					searchFormProps={searchFormProps}
					optionParams={{
						endpoint: 'courses/options',
					}}
					isCourse={true}
				/>
				<div className="mt-2">
					<FilterTags
						form={searchFormProps?.form as FormInstance<TFilterProps>}
						keyLabelMapper={keyLabelMapper}
						valueLabelMapper={valueLabelMapper}
						booleanKeys={[
							'featured',
							'downloadable',
							'virtual',
							'sold_individually',
						]}
					/>
				</div>
			</Card>
			<Card>
				<StatusTabs filters={filters} onChange={handleStatusTabChange} />
				<Table
					{...(defaultTableProps as unknown as TableProps<TCourseBaseRecord>)}
					{...tableProps}
					pagination={{
						...tableProps.pagination,
						...getDefaultPaginationProps({
							label: __('Course', 'power-course'),
						}),
					}}
					rowSelection={rowSelection}
					columns={columns}
					scroll={{ x: 1700 }}
					rowKey={(record) => record.id.toString()}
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
		</Spin>
	)
}

export default memo(Main)
