import { useCustomMutation, useApiUrl } from '@refinedev/core'
import { __ } from '@wordpress/i18n'
import { FormInstance, message } from 'antd'
import { useCallback } from 'react'

import { getErrorNotification } from '@/utils'

const useSave = ({ form }: { form: FormInstance }) => {
	const apiUrl = useApiUrl('power-course')
	const mutation = useCustomMutation()
	const { mutate } = mutation

	const handleSave = useCallback(() => {
		message.loading({
			content: __('Saving...', 'power-course'),
			duration: 0,
			key: 'save',
		})
		form.validateFields().then((values) => {
			mutate(
				{
					url: `${apiUrl}/settings`,
					method: 'post',
					values,
					errorNotification: getErrorNotification(
						__('Failed to save settings', 'power-course'),
						{ key: 'save', loadingKey: 'save' }
					),
				},
				{
					onSuccess: () => {
						message.success({
							content: __('Saved successfully', 'power-course'),
							key: 'save',
						})

						// 刷新頁面
						window.location.reload()

						// 使所有的query cache失效
						// invalidate({
						// 	invalidates: ['all'],
						// })
					},
				}
			)
		})
	}, [form])

	return {
		handleSave,
		mutation,
	}
}

export default useSave
