import { __ } from '@wordpress/i18n'
import { Table, TableProps, Tag } from 'antd'

import {
	ProductName,
	ProductPrice,
	SalesQuantity,
	ProductCat,
	ProductBoundCourses,
	ProductType,
	AccessPassSelector,
} from '@/components/product'
import useOptions from '@/components/product/ProductTable/hooks/useOptions'
import { TProductRecord } from '@/components/product/ProductTable/types'
import { useAccessPassOptions } from '@/pages/admin/AccessPasses/hooks'
import { getPostStatus } from '@/utils'

const useColumns = () => {
	// 表格層級抓一次啟用中的權限包選項，注入每列 Select，避免逐列重複查詢
	const { options: accessPassOptions, isLoading: isAccessPassLoading } =
		useAccessPassOptions()

	const { options } = useOptions({ endpoint: 'products/options' })
	const maxSales = options?.top_sales_products?.[0]?.total_sales || 0

	const columns: TableProps<TProductRecord>['columns'] = [
		Table.SELECTION_COLUMN,
		Table.EXPAND_COLUMN,
		{
			title: __('Product name', 'power-course'),
			dataIndex: 'name',
			width: 300,
			fixed: 'left',
			render: (_, record) => (
				<ProductName<TProductRecord>
					record={record}
					onClick={() => {
						window.open(record?.permalink, '_blank')
					}}
				/>
			),
		},
		{
			title: __('Product type', 'power-course'),
			dataIndex: 'type',
			width: 160,
			render: (_, record) => <ProductType record={record} />,
		},
		{
			title: __('Status', 'power-course'),
			dataIndex: 'status',
			width: 80,
			align: 'center',
			render: (_, record) => (
				<Tag color={getPostStatus(record?.status)?.color}>
					{getPostStatus(record?.status)?.label}
				</Tag>
			),
		},
		{
			title: __('Units sold', 'power-course'),
			dataIndex: 'total_sales',
			width: 100,
			align: 'center',
			render: (_, record) => (
				<SalesQuantity value={record?.total_sales} max={maxSales} />
			),
		},
		{
			title: __('Price', 'power-course'),
			dataIndex: 'price',
			width: 150,
			render: (_, record) => <ProductPrice record={record} />,
		},
		{
			title: __('Bound courses', 'power-course'),
			dataIndex: 'bind_courses_data',
			width: 320,
			render: (_, record) => <ProductBoundCourses record={record} />,
		},
		{
			title: __('Access pass', 'power-course'),
			dataIndex: 'access_pass_id',
			width: 200,
			render: (_, record) => (
				<AccessPassSelector
					record={record}
					options={accessPassOptions}
					loading={isAccessPassLoading}
				/>
			),
		},
		{
			title: __('Product category / Product tag', 'power-course'),
			dataIndex: 'category_ids',
			width: 220,
			render: (_, record) => <ProductCat record={record} />,
		},
	]

	// Issue #354：表頭一律單行，不讓「銷售數量」這類表頭被擠成兩三行
	// SELECTION_COLUMN / EXPAND_COLUMN 是 antd 以物件 identity 辨識的佔位欄，不可展開複製
	return columns.map((column) =>
		column === Table.SELECTION_COLUMN || column === Table.EXPAND_COLUMN
			? column
			: {
					...column,
					onHeaderCell: () => ({ style: { whiteSpace: 'nowrap' } }),
				}
	)
}

export default useColumns
