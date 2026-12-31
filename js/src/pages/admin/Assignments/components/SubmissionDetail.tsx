/**
 * 繳交詳情（Issue #131 P7）
 *
 * 學員 / 課程 / 作業摘要（#491）、學員文字內容與附件、批改操作與最後批改時間、學生背景資料、討論串（第二波）。
 * 附件不輸出實體路徑或可直連的 URL，一律經過權限端點下載
 * （`features/assignment/下載作業附件.feature`，DEC-08）。
 */
import { __, sprintf } from '@wordpress/i18n'
import { Descriptions, Divider, Drawer, Tag } from 'antd'
import { memo } from 'react'

import {
	useAssignmentDownloadUrl,
	useGradeSubmission,
	useStudentOverview,
} from '../hooks'
import { type TGradePayload, type TSubmissionDetailProps } from '../types'
import {
	getAttachmentKindIcon,
	getAttachmentKindLabel,
	getStatusColor,
	getStatusLabel,
} from '../utils'

import { GradeForm } from './GradeForm'
import { StudentOverview } from './StudentOverview'
import { SubmissionThread } from './SubmissionThread'

/** 欄位沒有資料時的顯示（學員、課程或作業已刪除） */
const EMPTY_CELL = <span className="text-gray-300">-</span>

/**
 * 繳交詳情元件
 */
const SubmissionDetailComponent = ({
	record,
	open,
	onClose,
	onGraded,
}: TSubmissionDetailProps) => {
	const { getAttachmentUrl } = useAssignmentDownloadUrl()
	const { grade, isGrading } = useGradeSubmission()
	const { overview, refetch: refetchOverview } = useStudentOverview(
		record?.user_id ?? 0,
		record?.course_id ?? 0
	)

	/**
	 * 送出批改結果，成功後同步刷新背景資料與外層列表 / 統計
	 *
	 * @param payload 批改狀態與評語
	 */
	const handleSubmit = (payload: TGradePayload) => {
		if (!record) {
			return
		}

		grade(record.id, payload, (graded) => {
			refetchOverview()
			onGraded(graded)
		})
	}

	return (
		<Drawer
			title={__('Submission details', 'power-course')}
			open={open}
			onClose={onClose}
			width={720}
		>
			{!!record && (
				<div className="pc-assignment-detail">
					{/* 放在最上面：連續批改時不必捲動就能確認是哪位學員、哪份作業 */}
					<Descriptions
						className="pc-assignment-detail__summary"
						size="small"
						column={1}
						items={[
							{
								key: 'student',
								label: __('Student', 'power-course'),
								children: (
									<span className="break-all">
										<span className="font-semibold">
											{record.customer_name || EMPTY_CELL}
										</span>{' '}
										<span className="text-gray-500">
											{record.customer_email}
										</span>
									</span>
								),
							},
							{
								key: 'course',
								label: __('Course', 'power-course'),
								children: record.course_title || EMPTY_CELL,
							},
							{
								key: 'assignment',
								label: __('Assignment', 'power-course'),
								children: record.assignment_title || EMPTY_CELL,
							},
							{
								key: 'submitted_at',
								label: __('Submitted at', 'power-course'),
								children: record.submitted_at || EMPTY_CELL,
							},
							{
								key: 'status',
								label: __('Status', 'power-course'),
								children: (
									<Tag color={getStatusColor(record.status)}>
										{getStatusLabel(record.status)}
									</Tag>
								),
							},
						]}
					/>

					<Divider />

					<div className="mb-2 font-semibold">
						{__('Submission content', 'power-course')}
					</div>
					<div className="whitespace-pre-wrap">{record.text_body}</div>

					<Divider />

					<div className="mb-2 font-semibold">
						{__('Attachments', 'power-course')}
					</div>
					{!record.attachments.length && (
						<div className="text-gray-400">
							{__('No attachments', 'power-course')}
						</div>
					)}
					{record.attachments.map((attachment) => (
						<div
							key={attachment.attachment_id}
							className="flex items-center gap-2"
						>
							<span title={getAttachmentKindLabel(attachment.kind)}>
								{getAttachmentKindIcon(attachment.kind)}
							</span>
							<a href={getAttachmentUrl(attachment.attachment_id)}>
								{attachment.file_name}
							</a>
						</div>
					))}

					<Divider />

					<div className="pc-assignment-graded-at mb-4">
						{sprintf(
							// translators: %s: 最後批改時間，未批改時為「尚未批改」
							__('Last graded at: %s', 'power-course'),
							record.graded_at ?? __('Not graded yet', 'power-course')
						)}
					</div>

					<GradeForm
						record={record}
						isGrading={isGrading}
						onSubmit={handleSubmit}
					/>

					<Divider />

					<StudentOverview overview={overview} />

					<Divider />

					{/* key 綁繳交 ID：換一筆就重新掛載，草稿與就地附加的訊息不會帶到下一筆 */}
					<SubmissionThread key={record.id} submissionId={record.id} />
				</div>
			)}
		</Drawer>
	)
}

export const SubmissionDetail = memo(SubmissionDetailComponent)
