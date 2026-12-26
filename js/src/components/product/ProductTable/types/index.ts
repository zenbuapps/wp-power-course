import { Dayjs } from 'dayjs'

import { TCoursesLimit } from '@/pages/admin/Courses/List/types'

export type TFilterProps = Partial<{
	s: string
	sku: string
	product_category_id?: string[]
	product_tag_id?: string[]
	product_brand_id?: string[]
	status: string
	featured: boolean
	downloadable: boolean
	virtual: boolean
	sold_individually: boolean
	backorders: string
	stock_status: string
	date_created: [Dayjs, Dayjs]
	is_course: boolean
	price_range: [number, number]
}>

export type TTerm = {
	id: string
	name: string
}
export type TStockStatus = 'instock' | 'outofstock' | 'onbackorder'
/**
 * WooCommerce 商品類型。
 *
 * 不可補 `| string`：TypeScript 的聯合會被 string 吸收，整個型別退化成 string，
 * 前面的字面量形同虛設，也無法指派給 antd-toolkit 中要求嚴格聯合的元件
 * （ProductName / ProductType 的 TBaseRecord['type']）。
 * 成員刻意與 antd-toolkit 的 TProductType 保持一致。
 */
export type TProductType =
	| 'simple'
	| 'variable'
	| 'grouped'
	| 'external'
	| 'subscription'
	| 'variable-subscription'
	| 'variation'
	| 'subscription_variation'

export type TProductAttribute = {
	name: string
	options: string[]
	position: number
}

export type TImage = {
	id: string
	url: string
}

export type TBindCoursesData = {
	id: string
	name: string
} & TCoursesLimit

export type TProductRecord = {
	id: string
	type: TProductType
	bundle_type: 'bundle' | ''
	depth: number
	name: string
	slug: string
	date_created: string
	date_modified: string
	status: string
	featured: boolean
	catalog_visibility: string
	description: string
	short_description: string
	sku: string
	virtual: boolean
	downloadable: boolean
	permalink: string
	price_html: string
	regular_price: string
	sale_price: string
	on_sale: boolean
	total_sales: number
	/** 前台顯示用額外銷量（Issue #269），前台顯示 = total_sales + 此值 */
	extra_sales_count?: number
	stock: number | null
	stock_status: TStockStatus
	manage_stock: boolean
	stock_quantity: number | null
	backorders: 'yes'
	backorders_allowed: boolean
	backordered: boolean
	low_stock_amount: number | null
	categories: TTerm[]
	tags: TTerm[]
	upsell_ids: number[]
	cross_sell_ids: number[]
	variations: number[]
	attributes: TProductAttribute[]
	category_ids: string[]
	tag_ids: string[]
	images?: TImage[]
	children?: TProductVariation[]
	parent_id?: string
	pbp_product_ids: string[]
	pbp_product_quantities: Record<string, number>
	sale_date_range: [number, number]
	is_free: 'yes' | 'no' | ''
	is_course: 'yes' | 'no' | ''
	qa_list: {
		key: string
		question: string
		answer: string
	}[]
	bundle_type_label: string
	/** @deprecated Issue #185 移除，保留向下相容 */
	exclude_main_course: 'yes' | 'no' | ''
	/**
	 * 前台是否顯示金額（Issue #268）。
	 * 'no' 時銷售頁、課程列表與手機固定 CTA 都不顯示金額；未設定視為 'yes' 以維持既有行為。
	 */
	show_course_price: 'yes' | 'no' | ''
	enable_bundles_sticky: 'yes' | 'no' | ''
	enable_mobile_fixed_cta: 'yes' | 'no' | ''
	/**
	 * 手機版底部固定 CTA 是否顯示價格（Issue #266）。
	 * 'no' 時前台隱藏價格、報名按鈕撐滿整列；未設定（'' / undefined）視為 'yes' 以維持既有行為。
	 */
	show_mobile_fixed_cta_price: 'yes' | 'no' | ''
	show_stock_quantity: 'yes' | 'no' | ''
	show_customer_amount: 'yes' | 'no' | ''
	show_total_sales: 'yes' | 'no' | ''
	show_rest_stock: 'yes' | 'no' | ''
	bind_courses_data: TBindCoursesData[]
	link_course_ids: string
	/**
	 * 已掛載的課程權限包 ID（Issue #252）。
	 * meta 以 int 儲存；空字串 / undefined 代表未掛載。
	 * 後端 `format_product_details()` 已回傳此欄位，供列表 Select 回填當前掛載值。
	 */
	access_pass_id?: number | string
}

export type TBundleProductRecord = TProductRecord & {
	bundle_type_label: string
	/** 自動上線時間 Unix timestamp（秒）；null = 無排程 */
	bundle_schedule_online: number | null
	/** 自動下線時間 Unix timestamp（秒）；null = 無排程 */
	bundle_schedule_offline: number | null
	/** 最近一次自動上線執行時間（Unix 秒），有值代表已自動上線 */
	bundle_schedule_online_done_at: number | null
	/** 最近一次自動下線執行時間（Unix 秒），有值代表已自動下線 */
	bundle_schedule_offline_done_at: number | null
	_subscription_price?: number
	_subscription_period_interval?: number
	_subscription_period?: 'day' | 'week' | 'month' | 'year'
	_subscription_length?: number
	_subscription_sign_up_fee?: number
	_subscription_trial_length?: number
	_subscription_trial_period?: 'day' | 'week' | 'month' | 'year'
}

export type TProductVariation = TProductRecord & {
	type: TProductType | 'variation' | 'subscription_variation'
	parent_id: string
	attributes: { [key: string]: string }
}

export type TProductSelectOption = {
	id: string
	type: TProductType
	name: string
	slug: string
	permalink: string
	is_course: boolean
}
