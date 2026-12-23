/**
 * 批改狀態篩選（Issue #131 P7；#360 改為帶筆數的底線頁籤）
 *
 * 全部 / 待批改 / 通過 / 未通過，只影響列表範圍，不影響統計卡
 * （統計卡的範圍由課程分頁決定，`features/assignment/查詢作業繳交列表.feature`）。
 * 每個頁籤帶該狀態的筆數，取自同一份統計（範圍 = 目前課程分頁）。
 * 選中只換顏色與底線、不改字重，切換時頁籤寬度不變。
 */
import { _x, __ } from '@wordpress/i18n'
import { Tabs } from 'antd'
import { memo } from 'react'

import {
	STATUS_ALL,
	SUBMISSION_STATUS,
	type TStatusFilter,
	type TStatusFilterProps,
} from '../types'

/**
 * 狀態篩選元件
 */
const StatusFilterComponent = ({
	value,
	onChange,
	stats,
}: TStatusFilterProps) => {
	const options: { value: TStatusFilter; label: string; count?: number }[] = [
		{
			value: STATUS_ALL,
			label: __('All', 'power-course'),
			count: stats?.total,
		},
		{
			value: SUBMISSION_STATUS.PENDING,
			label: _x('Pending', 'assignment submission status', 'power-course'),
			count: stats?.pending,
		},
		{
			value: SUBMISSION_STATUS.PASS,
			label: _x('Passed', 'assignment submission status', 'power-course'),
			count: stats?.pass,
		},
		{
			value: SUBMISSION_STATUS.FAIL,
			label: _x('Failed', 'assignment submission status', 'power-course'),
			count: stats?.fail,
		},
	]

	return (
		<div className="pc-assignment-status-filter">
			<Tabs
				activeKey={value}
				onChange={(key) => onChange(key as TStatusFilter)}
				items={options.map((option) => ({
					key: option.value,
					label: (
						<span className="flex items-center gap-x-2">
							<span className="pc-assignment-status-label">{option.label}</span>
							{undefined !== option.count && (
								<span className="pc-assignment-status-count rounded-full bg-gray-100 px-2 text-xs text-gray-500">
									{option.count}
								</span>
							)}
						</span>
					),
				}))}
			/>
		</div>
	)
}

export const StatusFilter = memo(StatusFilterComponent)
