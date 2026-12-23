import { QuestionCircleOutlined } from '@ant-design/icons'
import { Line, LineConfig } from '@ant-design/plots'
import { __, _x, sprintf } from '@wordpress/i18n'
import { Card, Form, Tooltip } from 'antd'
import { TrendIndicator } from 'antd-toolkit'
import dayjs from 'dayjs'
import { memo } from 'react'

import { useRevenueContext } from '@/pages/admin/Analytics/hooks'
import { TTotals } from '@/pages/admin/Analytics/types'
import {
	cards,
	tickFilter,
	getXLabelFormatter,
	isCrossYear,
	integerTickFilter,
} from '@/pages/admin/Analytics/utils'
import LoadingCard from '@/pages/admin/Analytics/ViewType/LoadingCard'

const Default = () => {
	const { viewTypeProps, form, isFetching } = useRevenueContext()
	const { revenueData, lastYearRevenueData } = viewTypeProps
	const isLastYear = form.getFieldValue(['compare_last_year'])

	const intervals = revenueData?.intervals || []
	const lastYearIntervals = isLastYear
		? lastYearRevenueData?.intervals || []
		: []

	const watchInterval = Form.useWatch(['interval'], form)

	const config: LineConfig = {
		data: [...intervals, ...lastYearIntervals],
		xField: 'interval_compared',
		colorField: isLastYear ? 'dataLabel' : undefined,
		point: {
			shapeField: 'square',
			sizeField: 1,
		},
		// Issue #365：離散的期間資料用直線段，平滑曲線會在資料點之間畫出不存在的弧線
		style: {
			lineWidth: 2,
		},
		axis: {
			y: {
				grid: true,
				gridLineWidth: 2,
				gridStroke: '#555',
			},

			x: {
				tickFilter,
				labelAutoRotate: false,
				labelFormatter: getXLabelFormatter(isCrossYear(intervals)),
			},
		},
	}

	if (isFetching) {
		return (
			<>
				<div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
					{cards.map((card) => (
						<LoadingCard key={card.slug} card={card} />
					))}
				</div>
			</>
		)
	}

	return (
		<>
			<div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
				{cards.map((card) => {
					// 檢查 revenueData?.totals 是否有 card.slug 這個 key
					if (undefined === revenueData?.totals?.[card.slug as keyof TTotals]) {
						return null
					}

					const total =
						(revenueData?.totals?.[card.slug as keyof TTotals] as number) || 0
					const lastYearTotal = isLastYear
						? (lastYearRevenueData?.totals?.[
								card.slug as keyof TTotals
							] as number) || 0
						: 0

					const thisYear = revenueData?.intervals?.[0]?.interval?.slice(0, 4)
					const lastYear = Number(thisYear) - 1
					return (
						<Card
							key={card.slug}
							title={
								<>
									{card.title}
									{card.tooltip && (
										<Tooltip title={card.tooltip}>
											<QuestionCircleOutlined className="ml-2 text-gray-300 cursor-pointer" />
										</Tooltip>
									)}
								</>
							}
							extra={
								<span className="text-sm text-gray-400">
									{isLastYear && (
										<TrendIndicator
											tooltipProps={{
												title: sprintf(
													// translators: 1: 年份, 2: 合計數值, 3: 單位
													__('%1$s total: %2$s %3$s', 'power-course'),
													lastYear,
													lastYearTotal.toLocaleString(),
													card.unit
												),
											}}
											value={total}
											compareValue={lastYearTotal}
										/>
									)}
									{_x('Total', 'analytics card total prefix', 'power-course')}
									<Tooltip
										title={sprintf(
											// translators: 1: 年份, 2: 合計數值, 3: 單位
											__('%1$s total: %2$s %3$s', 'power-course'),
											thisYear,
											total.toLocaleString(),
											card.unit
										)}
									>
										<span className="text-2xl text-primary font-semibold mx-2">
											{total.toLocaleString()}
										</span>
									</Tooltip>
									{card.unit}
								</span>
							}
							variant="borderless"
						>
							<Line
								{...config}
								{...('integer' in card && card.integer
									? {
											axis: {
												...config.axis,
												y: {
													...(config.axis as { y?: object })?.y,
													tickFilter: integerTickFilter,
												},
											},
										}
									: {})}
								yField={card.slug}
								height={300}
								tooltip={{
									title: ({
										date_start,
										date_end,
										interval,
										interval_compared,
									}) => {
										// 如果不是今年的數據，就不顯示
										if (
											interval.slice(0, 4) !== interval_compared.slice(0, 4)
										) {
											return null
										}

										if ('day' === watchInterval) {
											return interval
										}

										if (date_start && date_end) {
											const dateStart = dayjs(date_start).format('YYYY-MM-DD')
											const dateEnd = dayjs(date_end).format('YYYY-MM-DD')
											return `${dateStart} ~ ${dateEnd}`
										}
									},
									items: [
										{ name: card.title, channel: 'y' },
									],
								}}
							/>
						</Card>
					)
				})}
			</div>
		</>
	)
}

export default memo(Default)
