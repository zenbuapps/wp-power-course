import { __, sprintf } from '@wordpress/i18n'
import { Statistic, Tabs, TabsProps } from 'antd'
import { useWoocommerce } from 'antd-toolkit/wp'
import { memo } from 'react'

import { ToolkitHeading as Heading } from '@/components/general'
import { RoleGate } from '@/components/RoleGate'
import { ContactRemarks } from '@/components/user/ContactRemarks'
import { useRecord } from '@/components/user/StudentEditModal/hooks'
import { IS_ADMIN } from '@/utils/env'

import AutoFill from './AutoFill'
import Basic from './Basic'
import Cart from './Cart'
import Meta from './Meta'
import RecentOrders from './RecentOrders'

const items: TabsProps['items'] = [
	{
		key: 'Basic',
		label: __('Basic info', 'power-course'),
		children: <Basic />,
	},
	{
		key: 'AutoFill',
		label: __('Auto fill', 'power-course'),
		children: <AutoFill />,
	},
	{
		key: 'Meta',
		label: __('Other fields', 'power-course'),
		children: <Meta />,
	},
]

/**
 * F6/Q2=A：非 Administrator 僅保留「基本資料」Tab，
 * 隱藏「自動填入」（billing/shipping）與「其他欄位」（user_meta）兩個敏感 Tab。
 */
const visibleItems: TabsProps['items'] = IS_ADMIN
	? items
	: items?.filter((item) => item?.key === 'Basic')

/**
 * 學員詳細資料雙欄卡片
 *
 * 左欄：消費數據（6 個 Statistic，吃 record 統計欄位 + WooCommerce 貨幣符號）
 * + 用戶資料 Tabs（基本資料 / 自動填入 / 其他欄位）。
 * 右欄：聯絡註記 + 購物車 + 最近訂單。
 * 子區塊全透過 Context（useRecord / useIsEditing）取資料與編輯狀態。
 */
const DetailComponent = () => {
	const { currency } = useWoocommerce()
	const { symbol } = currency
	const record = useRecord()
	const {
		total_spend,
		orders_count,
		avg_order_value,
		date_last_active_local,
		date_last_order,
		user_registered_local,
		user_registered_human,
	} = record

	return (
		<div className="grid grid-cols-1 lg:grid-cols-2 gap-20">
			<div>
				{/* F6：消費數據僅 Administrator 可見 */}
				<RoleGate capability="admin">
					<Heading className="mb-8">
						{__('Consumption data', 'power-course')}
					</Heading>
					{record?.id && (
						<div className="grid grid-cols-2 gap-8">
							<Statistic
								className="mt-4"
								title={__('Total spend', 'power-course')}
								value={total_spend || 0}
								prefix={symbol}
							/>
							<Statistic
								className="mt-4"
								title={__('Total orders', 'power-course')}
								value={orders_count || 0}
							/>
							<Statistic
								className="mt-4"
								title={__('Average order value', 'power-course')}
								value={avg_order_value || 0}
								precision={2}
								prefix={symbol}
							/>
							<Statistic
								className="mt-4"
								title={__('Last active', 'power-course')}
								value={date_last_active_local || '-'}
							/>
							<Statistic
								className="mt-4"
								title={__('Last order', 'power-course')}
								value={date_last_order || '-'}
							/>
							<Statistic
								className="mt-4"
								title={
									user_registered_human
										? sprintf(
												// translators: %s: 註冊距今的人類可讀時間（如「3 個月前」）
												__('Registration time ( %s )', 'power-course'),
												user_registered_human
											)
										: __('Registration time', 'power-course')
								}
								value={user_registered_local || '-'}
							/>
						</div>
					)}
				</RoleGate>

				<Heading className="mb-8 mt-20">
					{__('User data', 'power-course')}
				</Heading>
				<Tabs items={visibleItems} />
			</div>
			<div className="grid grid-cols-1 md:grid-cols-2 gap-12">
				<div>
					<Heading className="mb-8">
						{__('Contact notes', 'power-course')}
					</Heading>

					<ContactRemarks record={record} />
				</div>
				{/* F6：購物車與最近訂單僅 Administrator 可見 */}
				<RoleGate capability="admin">
					<div>
						<Heading>{__('Cart', 'power-course')}</Heading>

						<Cart />

						<Heading>{__('Recent orders', 'power-course')}</Heading>

						<RecentOrders />
					</div>
				</RoleGate>
			</div>
		</div>
	)
}

export const Detail = memo(DetailComponent)
