/**
 * 作業批改列表的欄位定義（Issue #131 P7）
 *
 * 欄位對齊 specs/ui/作業批改頁.md「列表欄位」：
 * 學員姓名與 Email、課程、作業、繳交時間、批改狀態、附件大類圖示、討論未讀徽章。
 * 排序一律由後端 `submitted_at DESC, id DESC` 決定，不提供 client-side 排序。
 */
import { useWindowSize } from '@uidotdev/usehooks'
import { __ } from '@wordpress/i18n'
import { Badge, Button, Tag, type TableProps } from 'antd'
import { useMemo } from 'react'

import { type TSubmissionRecord } from '../types'
import {
	getAttachmentKindIcon,
	getAttachmentKindLabel,
	getStatusColor,
	getStatusLabel,
} from '../utils'

/** 欄位沒有資料時的顯示（與「附件」欄一致） */
const EMPTY_CELL = <span className="text-gray-300">-</span>

/**
 * 取得批改列表欄位
 *
 * @param onSelect 點擊「查看詳情」時的回呼
 */
const useColumns = (
	onSelect: (record: TSubmissionRecord) => void
): TableProps<TSubmissionRecord>['columns'] => {
	const { width } = useWindowSize()
	/** 手機（< 768）：不固定「詳情」欄，並把「作業」排到「課程」前面，第一眼看得到學員與作業（#435） */
	const isMobile = (width || 400) < 768

	return useMemo(() => {
		const columns: NonNullable<TableProps<TSubmissionRecord>['columns']> = [
			{
				title: __('Student', 'power-course'),
				dataIndex: 'customer_name',
				width: isMobile ? 130 : 180,
				render: (_value: string | null, record: TSubmissionRecord) => {
					// 學員帳號被刪除時後端 LEFT JOIN 不到 wp_users，姓名與 Email 皆為 null（#380）
					if (!record.customer_name && !record.customer_email) {
						return (
							<span className="text-gray-400">
								{__('(Deleted user)', 'power-course')}
							</span>
						)
					}

					return (
						<div>
							<div>{record.customer_name || EMPTY_CELL}</div>
							<div className="text-xs text-gray-400">
								{record.customer_email}
							</div>
						</div>
					)
				},
			},
			{
				title: __('Course', 'power-course'),
				dataIndex: 'course_title',
				width: 150,
				render: (_value: string | null, record: TSubmissionRecord) => {
					// 課程商品被刪除時 course_id 與 course_title 皆為 null（#380）
					if (!record.course_id) {
						return (
							<span className="text-gray-400">
								{__('(Deleted course)', 'power-course')}
							</span>
						)
					}

					return record.course_title || EMPTY_CELL
				},
			},
			{
				title: __('Assignment', 'power-course'),
				dataIndex: 'assignment_title',
				// 不設寬度：其他欄固定，剩下的空間都給作業名稱
				render: (_value: string | null, record: TSubmissionRecord) =>
					record.assignment_title || EMPTY_CELL,
			},
			{
				title: __('Submitted at', 'power-course'),
				dataIndex: 'submitted_at',
				width: 170,
			},
			{
				title: __('Status', 'power-course'),
				dataIndex: 'status',
				width: 90,
				render: (_value: string, record: TSubmissionRecord) => (
					<Tag color={getStatusColor(record.status)}>
						{getStatusLabel(record.status)}
					</Tag>
				),
			},
			{
				title: __('Attachments', 'power-course'),
				dataIndex: 'attachments',
				width: 80,
				render: (_value: unknown, record: TSubmissionRecord) => {
					// 同一大類只顯示一個圖示，避免一次繳交 10 張圖把欄位撐爆
					const kinds = Array.from(
						new Set(record.attachments.map((attachment) => attachment.kind))
					)

					if (!kinds.length) {
						return <span className="text-gray-300">-</span>
					}

					return (
						<span className="flex gap-1">
							{kinds.map((kind) => (
								<span
									key={kind}
									className="pc-attachment-kind-icon"
									title={getAttachmentKindLabel(kind)}
								>
									{getAttachmentKindIcon(kind)}
								</span>
							))}
						</span>
					)
				},
			},
			{
				title: __('Discussion', 'power-course'),
				dataIndex: 'unread_count',
				width: 70,
				render: (_value: number, record: TSubmissionRecord) => (
					<Badge
						className="pc-assignment-discuss-badge"
						count={record.unread_count}
						showZero
						color={record.unread_count > 0 ? undefined : '#d9d9d9'}
					/>
				),
			},
			{
				title: __('Details', 'power-course'),
				dataIndex: 'id',
				width: 110,
				// 不設 Table 的 scroll 也會套用 position: sticky，不會多插 measure row
				fixed: isMobile ? undefined : 'right',
				render: (_value: number, record: TSubmissionRecord) => (
					<Button size="small" onClick={() => onSelect(record)}>
						{__('View details', 'power-course')}
					</Button>
				),
			},
		]

		if (isMobile) {
			const [student, course, assignment, ...rest] = columns
			return [student, assignment, course, ...rest]
		}

		return columns
	}, [onSelect, isMobile])
}

export default useColumns
