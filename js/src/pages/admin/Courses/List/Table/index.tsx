import { useTable } from '@refinedev/antd'
import { HttpError } from '@refinedev/core'
import { __ } from '@wordpress/i18n'
import { Table, FormInstance, Spin, TableProps, Card } from 'antd'
import { useRowSelection } from 'antd-toolkit'
import { FilterTags } from 'antd-toolkit/refine'
import { memo } from 'react'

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

const Main = () => {
	const { tableProps, searchFormProps } = useTable<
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
				<div className="mb-4 flex justify-end">
					<DeleteButton
						selectedRowKeys={selectedRowKeys}
						setSelectedRowKeys={setSelectedRowKeys}
					/>
				</div>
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
			</Card>
		</Spin>
	)
}

export default memo(Main)
