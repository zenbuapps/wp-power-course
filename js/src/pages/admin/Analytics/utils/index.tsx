import { __ } from '@wordpress/i18n'
import { DatePickerProps, TimeRangePickerProps } from 'antd'
import dayjs from 'dayjs'

export const FORMAT = 'YYYY-MM-DDTHH:mm:ss'

export const RANGE_PRESETS: TimeRangePickerProps['presets'] = [
	{
		label: __('Today', 'power-course'),
		value: [dayjs().startOf('day'), dayjs().endOf('day')],
	},
	{
		label: __('Last 7 days', 'power-course'),
		value: [dayjs().add(-7, 'd').startOf('day'), dayjs().endOf('day')],
	},
	{
		label: __('Last 14 days', 'power-course'),
		value: [dayjs().add(-14, 'd').startOf('day'), dayjs().endOf('day')],
	},
	{
		label: __('Last 30 days', 'power-course'),
		value: [dayjs().add(-30, 'd').startOf('day'), dayjs().endOf('day')],
	},
	{
		label: __('Last 90 days', 'power-course'),
		value: [dayjs().add(-90, 'd').startOf('day'), dayjs().endOf('day')],
	},
	{
		label: __('Last 180 days', 'power-course'),
		value: [dayjs().add(-180, 'd').startOf('day'), dayjs().endOf('day')],
	},
	{
		label: __('Last 365 days', 'power-course'),
		value: [dayjs().add(-365, 'd').startOf('day'), dayjs().endOf('day')],
	},
	{
		label: __('Month to date', 'power-course'),
		value: [dayjs().startOf('month'), dayjs().endOf('day')],
	},
	{
		label: __('Year to date', 'power-course'),
		value: [dayjs().startOf('year'), dayjs().endOf('day')],
	},
]

// Disabled 732 days from the selected date
export const maxDateRange: DatePickerProps['disabledDate'] = (
	current,
	{ from }
) => {
	if (current && current > dayjs().endOf('day')) {
		return true
	}
	if (from) {
		return Math.abs(current.diff(from, 'days')) >= 366
	}

	return false
}

// 避免刻度太密集：最多保留約 10 個刻度，平均抽稀（Issue #365：不再靠旋轉標籤硬塞）
export const MAX_X_TICKS = 10

export const tickFilter = (
	_datum: string,
	index: number,
	datums: string[]
): boolean => {
	const length = datums?.length || 0
	const step = Math.max(1, Math.ceil(length / MAX_X_TICKS))
	return index % step === 0
}

/**
 * x 軸日期標籤：依日（YYYY-MM-DD）只顯示 MM-DD，資料跨年時才帶年份；
 * 其他格式（依週、依月、依季）原樣顯示
 */
export const getXLabelFormatter =
	(crossYear: boolean) =>
	(datum: unknown): string => {
		const value = String(datum ?? '')
		if (!crossYear && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
			return value.slice(5)
		}
		return value
	}

/** 資料區間是否跨年（看第一筆與最後一筆的年份） */
export const isCrossYear = (intervals: { interval?: string }[]): boolean => {
	const first = intervals?.[0]?.interval?.slice(0, 4)
	const last = intervals?.[intervals.length - 1]?.interval?.slice(0, 4)
	return !!first && !!last && first !== last
}

/** y 軸只保留整數刻度（件數類卡片用，避免出現 0.2、0.4 件） */
export const integerTickFilter = (datum: unknown): boolean =>
	Number.isInteger(Number(datum))

export const cards = [
	{
		title: __('Total revenue', 'power-course'),
		slug: 'total_sales',
		unit: __('NT$', 'power-course'),
		tooltip: __(
			'Total revenue (received amount) = Original sales (product price × quantity) - Coupon discount - Refunds + Shipping',
			'power-course'
		),
	},
	{
		title: __('Net revenue', 'power-course'),
		slug: 'net_revenue',
		unit: __('NT$', 'power-course'),
		tooltip: __('Net revenue = Total revenue - Shipping', 'power-course'),
	},
	{
		title: __('Shipping', 'power-course'),
		slug: 'shipping',
		unit: __('NT$', 'power-course'),
	},
	{
		title: __('Total orders', 'power-course'),
		slug: 'orders_count',
		integer: true,
		unit: __('pcs', 'power-course'),
	},
	{
		title: __('Completed orders', 'power-course'),
		slug: 'non_refunded_orders_count',
		integer: true,
		unit: __('pcs', 'power-course'),
		tooltip: __(
			'Completed orders = Total orders - Refunded orders',
			'power-course'
		),
	},
	{
		title: __('Refunded orders', 'power-course'),
		slug: 'refunded_orders_count',
		integer: true,
		unit: __('pcs', 'power-course'),
	},
	{
		title: __('Refund amount', 'power-course'),
		slug: 'refunds',
		unit: __('NT$', 'power-course'),
	},
	{
		title: __('Student count', 'power-course'),
		slug: 'student_count',
		integer: true,
		unit: __('people', 'power-course'),
	},
	{
		title: __('Finished lessons count', 'power-course'),
		slug: 'finished_chapters_count',
		integer: true,
		unit: __('pcs', 'power-course'),
	},

	// 以下為 WC 原本就有的數據
	{
		title: __('Items sold', 'power-course'),
		slug: 'num_items_sold',
		integer: true,
		unit: __('pcs', 'power-course'),
	},
	{
		title: __('Items sold', 'power-course'),
		slug: 'items_sold', // product query 才會出現
		integer: true,
		unit: __('pcs', 'power-course'),
	},
	{
		title: __('Coupon amount', 'power-course'),
		slug: 'coupons',
		unit: __('NT$', 'power-course'),
	},
	{
		title: __('Coupon count', 'power-course'),
		slug: 'coupons_count',
		integer: true,
		unit: __('pcs', 'power-course'),
	},

	// {
	// 	title: '稅金',
	// 	slug: 'taxes',
	// },

	{
		title: __('Avg items per order', 'power-course'),
		slug: 'avg_items_per_order',
		unit: __('pcs', 'power-course'),
	},
	{
		title: __('Avg order value', 'power-course'),
		slug: 'avg_order_value',
		unit: __('NT$', 'power-course'),
	},
	{
		title: __('Total customers', 'power-course'),
		slug: 'total_customers',
		unit: __('people', 'power-course'),
	},
]
