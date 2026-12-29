/**
 * 作業繳交列表（Issue #131 P7）
 *
 * 分頁由後端的 limit / offset 控制（每頁上限 200 筆），排序固定為繳交時間由新到舊，
 * 不提供 client-side 排序，避免與 CSV 匯出的順序不一致。
 *
 * 刻意不設定 `scroll` 與欄位 `ellipsis`：rc-table 只要偵測到水平捲動或 ellipsis
 * 就會在 tbody 多插一列 `.ant-table-measure-row`，讓「列數」的語意變得不可靠。
 * 窄螢幕改由外層 div 的 overflow-x-auto 水平捲動，不會插入 measure row（#342）。
 * 表格本身要有最小寬度，外層才會出現捲軸；否則表格會跟著容器縮到 300px 左右，欄位文字一字一行。
 * 最小寬度只加在內層 <table>（components.table），Table 外框與分頁器維持容器寬度，手機上分頁器不會被推出畫面。
 */

/** 表格最小寬度（px）：扣掉固定寬度的欄位後，「作業」欄至少還有 160px */
const TABLE_MIN_WIDTH = 1010
import { __ } from '@wordpress/i18n'
import { Empty, Table } from 'antd'
import { memo } from 'react'

import { useColumns } from '../hooks'
import { type TSubmissionRecord, type TSubmissionTableProps } from '../types'

/** 每頁筆數選項（後端 SubmissionFilter 上限 200） */
const PAGE_SIZE_OPTIONS = ['20', '50', '100', '200']

/** 內層 <table>：加上最小寬度 */
const MinWidthTable = (props: React.TableHTMLAttributes<HTMLTableElement>) => (
	<table {...props} style={{ ...props.style, minWidth: TABLE_MIN_WIDTH }} />
)

/**
 * 繳交列表元件
 */
const SubmissionTableComponent = ({
	items,
	total,
	page,
	pageSize,
	isFetching,
	onPageChange,
	onSelect,
}: TSubmissionTableProps) => {
	const columns = useColumns(onSelect)

	return (
		<div className="pc-assignment-submission-table overflow-x-auto">
			<Table<TSubmissionRecord>
				components={{ table: MinWidthTable }}
				// 依欄位設定的寬度排版，長作業名稱不會把其他欄壓扁（#435）
				tableLayout="fixed"
				rowKey="id"
				columns={columns}
				dataSource={items}
				loading={isFetching}
				locale={{
					emptyText: (
						<Empty
							image={Empty.PRESENTED_IMAGE_SIMPLE}
							description={__('No submissions', 'power-course')}
						/>
					),
				}}
				pagination={{
					current: page,
					pageSize,
					total,
					showSizeChanger: true,
					pageSizeOptions: PAGE_SIZE_OPTIONS,
					onChange: onPageChange,
				}}
			/>
		</div>
	)
}

export const SubmissionTable = memo(SubmissionTableComponent)
