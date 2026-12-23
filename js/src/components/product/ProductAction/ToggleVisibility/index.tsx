import { EyeOutlined, EyeInvisibleOutlined } from '@ant-design/icons'
import { useUpdate } from '@refinedev/core'
import { __, sprintf } from '@wordpress/i18n'
import { Tooltip, Button } from 'antd'
import { toFormData } from 'antd-toolkit'
import { FC } from 'react'

import { TCourseBaseRecord } from '@/pages/admin/Courses/List/types'

/**
 * 切換商品目錄可見度（ToggleVisibility 與列操作欄的「⋯」選單共用）
 */
export const useToggleVisibility = (record: TCourseBaseRecord) => {
	const { catalog_visibility = 'visible', id } = record
	const isVisible = catalog_visibility !== 'hidden'

	const { mutate: update, isLoading } = useUpdate()

	const handleToggle = () => {
		const formData = toFormData({
			catalog_visibility: isVisible ? 'hidden' : 'visible',
		})
		update({
			resource: 'courses',
			dataProviderName: 'power-course',
			values: formData,
			id,
			meta: {
				headers: { 'Content-Type': 'multipart/form-data;' },
			},
		})
	}

	return { isVisible, handleToggle, isLoading }
}

const ToggleVisibility: FC<{
	record: TCourseBaseRecord
}> = ({ record }) => {
	const { isVisible, handleToggle, isLoading } = useToggleVisibility(record)

	return (
		<Tooltip
			title={sprintf(
				// translators: %s: 目前可見度狀態
				__('Toggle product catalog visibility, currently %s', 'power-course'),
				isVisible ? __('visible', 'power-course') : __('hidden', 'power-course')
			)}
		>
			{isVisible ? (
				<Button
					loading={isLoading}
					type="text"
					icon={<EyeOutlined className="text-gray-400" />}
					onClick={handleToggle}
				/>
			) : (
				<Button
					loading={isLoading}
					type="text"
					icon={<EyeInvisibleOutlined className="text-yellow-700" />}
					onClick={handleToggle}
				/>
			)}
		</Tooltip>
	)
}

export default ToggleVisibility
