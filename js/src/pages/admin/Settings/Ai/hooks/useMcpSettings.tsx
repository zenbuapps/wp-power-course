import { useCustom, useApiUrl, useCustomMutation } from '@refinedev/core'
import { __ } from '@wordpress/i18n'
import { message } from 'antd'
import { useCallback } from 'react'

import { TMcpSettings } from '@/types/mcp'

type TSettingsResponse = {
	code: string
	data: TMcpSettings
	message: string
}

/**
 * 取得 MCP 整體設定
 *
 * 對應 GET /power-course/mcp/settings
 *
 * 此 hook 服務 Settings > AI tab，讀寫 MCP settings 中的
 * allow_update / allow_delete flag。MCP 後台管理 tab 已移除。
 *
 * @param options         選項
 * @param options.enabled 是否發出請求；端點僅限 admin，未開啟 AI 頁籤時不需要請求
 */
export const useMcpSettings = ({ enabled = true } = {}) => {
	const apiUrl = useApiUrl('power-course')
	const queryResult = useCustom<TSettingsResponse>({
		url: `${apiUrl}/mcp/settings`,
		method: 'get',
		queryOptions: { enabled },
	})

	const settings: TMcpSettings = queryResult.data?.data?.data ?? {
		enabled: false,
		enabled_categories: [],
		allow_update: false,
		allow_delete: false,
	}

	return {
		settings,
		isLoading: queryResult.isLoading,
		isFetching: queryResult.isFetching,
		refetch: queryResult.refetch,
	}
}

/**
 * 儲存 MCP 整體設定
 *
 * 對應 POST /power-course/mcp/settings
 *
 * 此 hook 服務 Settings > AI tab，讀寫 MCP settings 中的
 * allow_update / allow_delete flag。MCP 後台管理 tab 已移除。
 */
export const useSaveMcpSettings = () => {
	const apiUrl = useApiUrl('power-course')
	const { mutate, isLoading } = useCustomMutation()

	const save = useCallback(
		(values: TMcpSettings, onSuccess?: () => void) => {
			message.loading({
				content: __('Saving...', 'power-course'),
				duration: 0,
				key: 'save-mcp-settings',
			})
			mutate(
				{
					url: `${apiUrl}/mcp/settings`,
					method: 'post',
					values,
				},
				{
					onSuccess: () => {
						message.success({
							content: __('MCP settings saved', 'power-course'),
							key: 'save-mcp-settings',
						})
						onSuccess?.()
					},
					onError: () => {
						message.error({
							content: __(
								'Failed to save, please try again later',
								'power-course'
							),
							key: 'save-mcp-settings',
						})
					},
				}
			)
		},
		[apiUrl, mutate]
	)

	return { save, isLoading }
}
