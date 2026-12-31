import { CrudFilters } from '@refinedev/core'

import { TFilterProps } from '@/components/product/ProductTable/types'

export const onSearch = (
	values: TFilterProps
): CrudFilters | Promise<CrudFilters> => {
	return [
		{
			field: 's',
			operator: 'eq',
			value: values.s,
		},
		{
			field: 'sku',
			operator: 'eq',
			value: values.sku,
		},
		{
			field: 'product_category_id',
			operator: 'in',
			value: values.product_category_id,
		},
		{
			field: 'product_tag_id',
			operator: 'in',
			value: values.product_tag_id,
		},
		{
			field: 'product_brand_id',
			operator: 'in',
			value: values.product_brand_id,
		},
		{
			// 用 eq 而不是 in：初始篩選（getInitialFilters）是 status eq []，
			// Refine 依 field + operator 合併，operator 不同會兩筆並存，
			// dataProvider 又是後寫蓋前寫，空陣列會把選到的狀態蓋掉（#355）。
			// dataProvider 對 eq / in 的陣列值序列化方式相同（status[]=...）。
			field: 'status',
			operator: 'eq',
			value: values.status,
		},
		{
			field: 'featured',
			operator: 'eq',
			value: values.featured,
		},
		{
			// 選「全部」時不送這個參數：後端收到空字串會當成「否」，只列出非課程商品（Issue #492）
			field: 'is_course',
			operator: 'eq',
			value: values.is_course || undefined,
		},
		{
			field: 'downloadable',
			operator: 'eq',
			value: values.downloadable,
		},
		{
			field: 'virtual',
			operator: 'eq',
			value: values.virtual,
		},
		{
			field: 'sold_individually',
			operator: 'eq',
			value: values.sold_individually,
		},
		{
			field: 'backorders',
			operator: 'eq',
			value: values.backorders,
		},
		{
			field: 'stock_status',
			operator: 'eq',
			value: values.stock_status,
		},
		{
			field: 'date_created',
			operator: 'between',
			value: values?.date_created,
		},
		{
			field: 'price_range',
			operator: 'eq',
			value: values?.price_range,
		},
	]
}
