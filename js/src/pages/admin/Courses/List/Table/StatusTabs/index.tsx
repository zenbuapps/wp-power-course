import { CrudFilters, LogicalFilter, useList } from '@refinedev/core'
import { __ } from '@wordpress/i18n'
import { Tabs } from 'antd'
import { memo, useMemo } from 'react'

import { statusOptions } from '@/utils'

/** 「全部」頁籤的 key（不帶狀態篩選，等於後端預設的狀態範圍） */
export const STATUS_TAB_ALL = 'all'

/** 狀態頁籤順序 */
const TAB_ORDER = [
	'publish',
	'draft',
	'pending',
	'future',
	'private',
]

type TStatusTabsProps = {
	/** 目前已套用的篩選（useTable 的 filters） */
	filters: CrudFilters
	/** 點頁籤：'all' 或 post status */
	onChange: (key: string) => void
}

/** 從已套用的篩選取出「單一狀態」，沒有或多選時視為「全部」 */
export const getActiveStatusKey = (filters: CrudFilters): string => {
	// 取最後一筆：dataProvider 對同一個 field 是後寫蓋前寫
	const statusFilter = [...filters]
		.reverse()
		.find((filter) => 'field' in filter && 'status' === filter.field) as
		| LogicalFilter
		| undefined
	const value = statusFilter?.value
	const statuses = (Array.isArray(value) ? value : [value]).filter(Boolean)
	return 1 === statuses.length ? String(statuses[0]) : STATUS_TAB_ALL
}

/**
 * 單一頁籤的筆數
 *
 * 以目前的篩選（換掉狀態）打一次 per_page=1，讀回應的總筆數，
 * 所以筆數與點進該頁籤後列表的總筆數一致。重新查詢期間沿用上一次的數字，頁籤寬度不跳動。
 */
const StatusCount = ({
	filters,
	status,
}: {
	filters: CrudFilters
	status: string
}) => {
	const countFilters = useMemo<CrudFilters>(() => {
		const others = filters.filter(
			(filter) => !('field' in filter && 'status' === filter.field)
		)
		return STATUS_TAB_ALL === status
			? others
			: [...others, { field: 'status', operator: 'in', value: [status] }]
	}, [filters, status])

	const { data } = useList({
		resource: 'courses',
		dataProviderName: 'power-course',
		filters: countFilters,
		pagination: { current: 1, pageSize: 1 },
		queryOptions: { keepPreviousData: true },
	})

	// antd-toolkit 的 dataProvider 把 X-WP-Total 為 0 視為 falsy 而回傳 1，
	// 所以沒有任何資料列時以 0 為準
	const count = data?.data?.length ? data.total : 0

	return (
		<span className="pc-course-status-count rounded-full bg-gray-100 px-2 text-xs text-gray-500">
			{count}
		</span>
	)
}

/**
 * 課程列表狀態頁籤（#355）
 *
 * 全部／已發布／草稿／待審閱／排程中／私密，「全部」在最左、每個頁籤帶筆數。
 * 點頁籤直接套用狀態篩選，與篩選卡其他條件疊加。選中只換顏色與底線，字重固定。
 */
const StatusTabsComponent = ({ filters, onChange }: TStatusTabsProps) => {
	const activeKey = getActiveStatusKey(filters)

	// 順序：全部 → 已發布 → 草稿 → 待審閱 → 排程中 → 私密（文案沿用 statusOptions）
	const tabs = [
		{ value: STATUS_TAB_ALL, label: __('All', 'power-course') },
		...TAB_ORDER.map((value) =>
			statusOptions.find((option) => option.value === value)
		).filter((option): option is (typeof statusOptions)[number] => !!option),
	]

	return (
		<Tabs
			className="pc-course-status-tabs"
			activeKey={activeKey}
			onChange={onChange}
			items={tabs.map(({ value, label }) => ({
				key: value,
				label: (
					<span className="flex items-center gap-x-2">
						<span>{label}</span>
						<StatusCount filters={filters} status={value} />
					</span>
				),
			}))}
		/>
	)
}

export const StatusTabs = memo(StatusTabsComponent)
