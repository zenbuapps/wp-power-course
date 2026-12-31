import { useLink, useNavigation } from '@refinedev/core'
import { __, sprintf } from '@wordpress/i18n'
import { TableProps, Tag } from 'antd'

import { TAsRecord } from '@/pages/admin/Emails/types'
import { getASLogEvent, getASStatus } from '@/utils'

/** 欄位沒有資料時的顯示 */
const EMPTY_CELL = <span className="text-gray-300">-</span>

/**
 * 「排程作業」列表欄位（#465、#479）
 *
 * 只放站長需要的資訊；Hook 名稱、參數、執行紀錄原文等技術資料收在展開列（見 AsTable）。
 */
const useAsColumns = () => {
	const Link = useLink()
	const { editUrl } = useNavigation()

	const columns: TableProps<TAsRecord>['columns'] = [
		{
			title: __('Email name', 'power-course'),
			dataIndex: 'emails',
			width: 220,
			render: (emails: TAsRecord['emails']) =>
				emails.length
					? emails.map(({ id, name }) => (
							<div key={id}>
								{null === name ? (
									<span className="text-gray-400">
										{sprintf(
											// translators: %s: 已刪除的信件 ID
											__('#%s (deleted)', 'power-course'),
											id
										)}
									</span>
								) : (
									<Link to={editUrl('emails', id)}>{name || `#${id}`}</Link>
								)}
							</div>
						))
					: EMPTY_CELL,
		},
		{
			title: __('Recipients', 'power-course'),
			dataIndex: 'recipients',
			width: 240,
			render: (recipients: TAsRecord['recipients'], { recipients_total }) => {
				if (!recipients_total) {
					return EMPTY_CELL
				}
				const rest = recipients_total - recipients.length
				return (
					<>
						{recipients.map(({ id, name, email }) => (
							<div key={id}>
								{name || email || (
									<span className="text-gray-400">
										{__('(Deleted user)', 'power-course')} #{id}
									</span>
								)}
								{!!name && !!email && (
									<span className="text-xs text-gray-400 ml-2 break-all">
										{email}
									</span>
								)}
							</div>
						))}
						{rest > 0 && (
							<div className="text-gray-400">
								{sprintf(
									// translators: 1: 沒有列出的收件人數, 2: 收件人總數
									__('and %1$s more, %2$s in total', 'power-course'),
									rest,
									recipients_total
								)}
							</div>
						)}
					</>
				)
			},
		},
		{
			title: __('Status', 'power-course'),
			width: 88,
			align: 'center',
			dataIndex: 'status_name',
			render: (status_name: string) => {
				const { label, color } = getASStatus(status_name)
				return (
					<Tag className="m-0" color={color}>
						{label}
					</Tag>
				)
			},
		},
		{
			title: __('Scheduled time', 'power-course'),
			dataIndex: 'schedule_local',
			width: 170,
			render: (schedule_local: string) => schedule_local || EMPTY_CELL,
		},
		{
			title: __('Execution log', 'power-course'),
			dataIndex: 'log_events',
			width: 260,
			render: (log_events: TAsRecord['log_events']) =>
				log_events.length
					? log_events.map(({ time, event }, index) => (
							<div key={index}>
								{time}
								<span
									className={`ml-2 ${'failed' === event ? 'text-red-500' : ''}`}
								>
									{getASLogEvent(event)}
								</span>
							</div>
						))
					: EMPTY_CELL,
		},
	]

	return columns
}

export default useAsColumns
