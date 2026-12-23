import {
	CopyOutlined,
	EditOutlined,
	ExportOutlined,
	EyeInvisibleOutlined,
	EyeOutlined,
} from '@ant-design/icons'
import { __ } from '@wordpress/i18n'
import { FC } from 'react'
import { SiGoogleclassroom } from 'react-icons/si'

import { RowActions, useDuplicate } from '@/components/general'
import { useEnv } from '@/hooks'
import { TCourseBaseRecord } from '@/pages/admin/Courses/List/types'

import { useToggleVisibility } from './ToggleVisibility'

/**
 * 課程列表操作欄（#344）
 *
 * 外露：編輯 → 銷售頁 → 教室（沒有章節時 disabled 並說明原因）
 * 「⋯」選單：複製課程、在商品目錄顯示／隱藏
 */
export const ProductAction: FC<{
	record: TCourseBaseRecord
}> = ({ record }) => {
	const { SITE_URL, COURSE_PERMALINK_STRUCTURE } = useEnv()
	const { handleDuplicate, isLoading: isDuplicating } = useDuplicate({
		id: record?.id,
		invalidateProps: { resource: 'courses' },
	})
	const {
		isVisible,
		handleToggle,
		isLoading: isToggling,
	} = useToggleVisibility(record)

	return (
		<RowActions
			actions={[
				{
					key: 'edit',
					label: __('Edit', 'power-course'),
					icon: <EditOutlined />,
					href: `#/courses/edit/${record?.id}`,
				},
				{
					key: 'sales-page',
					label: __('Sales page', 'power-course'),
					icon: <ExportOutlined />,
					href: `${SITE_URL}/${COURSE_PERMALINK_STRUCTURE}/${record?.slug}`,
					external: true,
				},
				{
					key: 'classroom',
					label: __('Classroom', 'power-course'),
					icon: <SiGoogleclassroom className="relative top-0.5" />,
					href: record?.classroom_link || undefined,
					external: true,
					disabled: !record?.classroom_link,
					disabledReason: __(
						'This course has no chapters and cannot enter the classroom',
						'power-course'
					),
				},
			]}
			menuActions={[
				{
					key: 'duplicate',
					label: __('Duplicate course', 'power-course'),
					icon: <CopyOutlined />,
					disabled: isDuplicating,
					onClick: handleDuplicate,
				},
				{
					key: 'visibility',
					label: isVisible
						? __('Hide from catalog', 'power-course')
						: __('Show in catalog', 'power-course'),
					icon: isVisible ? <EyeInvisibleOutlined /> : <EyeOutlined />,
					disabled: isToggling,
					onClick: handleToggle,
				},
			]}
		/>
	)
}
