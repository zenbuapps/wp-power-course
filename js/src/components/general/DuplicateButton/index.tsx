import { CopyOutlined } from '@ant-design/icons'
import {
	useCustomMutation,
	useApiUrl,
	useInvalidate,
	UseInvalidateProp,
} from '@refinedev/core'
import { __ } from '@wordpress/i18n'
import { Button, Tooltip, TooltipProps } from 'antd'
import { FC, memo } from 'react'

/**
 * 複製文章 / 商品的邏輯（DuplicateButton 與列操作欄的「⋯」選單共用）
 */
export const useDuplicate = ({
	id,
	invalidateProps,
}: {
	id: string
	invalidateProps: Omit<UseInvalidateProp, 'invalidates'>
}) => {
	const { mutate: duplicate, isLoading } = useCustomMutation()
	const apiUrl = useApiUrl('power-course')
	const invalidate = useInvalidate()

	const handleDuplicate = () => {
		duplicate(
			{
				url: `${apiUrl}/duplicate/${id}`,
				method: 'post',
				values: {},
			},
			{
				onSuccess: () => {
					invalidate({
						dataProviderName: 'power-course',
						invalidates: ['list'],
						...invalidateProps,
					})
				},
			}
		)
	}

	return { handleDuplicate, isLoading }
}

const DuplicateButtonComponent: FC<{
	id: string
	tooltipProps?: TooltipProps
	invalidateProps: Omit<UseInvalidateProp, 'invalidates'>
}> = ({ id, invalidateProps, tooltipProps }) => {
	const { handleDuplicate, isLoading } = useDuplicate({ id, invalidateProps })

	return (
		<>
			<Tooltip title={__('Duplicate', 'power-course')} {...tooltipProps}>
				<Button
					type="text"
					className="text-gray-400"
					icon={<CopyOutlined />}
					onClick={handleDuplicate}
					loading={isLoading}
				/>
			</Tooltip>
		</>
	)
}

export const DuplicateButton = memo(DuplicateButtonComponent)
