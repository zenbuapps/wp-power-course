import { useCustomMutation, useApiUrl, useInvalidate } from '@refinedev/core'
import { __ } from '@wordpress/i18n'
import { Select, Button, Space, DatePicker, message } from 'antd'
import { Dayjs } from 'dayjs'
import { memo, useState } from 'react'

import { useCourseSelect } from '@/hooks'
import { getErrorNotification } from '@/utils'

const GrantCourseAccessComponent = ({
	user_ids,
	label,
	onSuccess,
}: {
	user_ids: string[]
	label?: string
	/** 加入成功後的 callback（例如關閉外層 Modal） */
	onSuccess?: () => void
}) => {
	const { selectProps, courseIds: course_ids } = useCourseSelect()

	const [time, setTime] = useState<Dayjs | undefined>(undefined)

	const { mutate, isLoading } = useCustomMutation()
	const apiUrl = useApiUrl('power-course')
	const invalidate = useInvalidate()

	const handleClick = () => {
		mutate(
			{
				url: `${apiUrl}/courses/add-students`,
				method: 'post',
				values: {
					user_ids,
					course_ids,
					expire_date: time ? time.unix() : 0,
				},
				config: {
					headers: {
						'Content-Type': 'multipart/form-data;',
					},
				},
				errorNotification: getErrorNotification(
					__('Failed to add student', 'power-course'),
					{ key: 'add-students' }
				),
			},
			{
				onSuccess: () => {
					message.success({
						content: __('Student added successfully', 'power-course'),
						key: 'add-students',
					})
					invalidate({
						resource: 'users',
						invalidates: ['list'],
					})
					invalidate({
						resource: 'students',
						dataProviderName: 'power-course',
						invalidates: ['list'],
					})
					onSuccess?.()
				},
			}
		)
	}

	return (
		<>
			{label && <label className="tw-block mb-2">{label}</label>}
			<Space.Compact className="w-full">
				<Select {...selectProps} />
				<DatePicker
					placeholder={__('Leave empty for unlimited', 'power-course')}
					value={time}
					showTime
					format="YYYY-MM-DD HH:mm"
					onChange={(value: Dayjs) => {
						setTime(value)
					}}
				/>
				<Button
					type="primary"
					loading={isLoading}
					disabled={!user_ids.length || !course_ids.length}
					onClick={handleClick}
				>
					{__('Add other courses', 'power-course')}
				</Button>
			</Space.Compact>
		</>
	)
}

export const GrantCourseAccess = memo(GrantCourseAccessComponent)
