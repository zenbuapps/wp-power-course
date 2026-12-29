import { useCustom, useApiUrl, useCustomMutation } from '@refinedev/core'
import { useQueryClient } from '@tanstack/react-query'
import { __ } from '@wordpress/i18n'
import { message } from 'antd'
import { useCallback } from 'react'

import { TMcpSettings } from '@/types/mcp'
import { getErrorNotification } from '@/utils'

type TSettingsResponse = {
	code: string
	data: TMcpSettings
	message: string
}

/** 自訂 query key，儲存成功後才能直接更新快取 */
const MCP_SETTINGS_QUERY_KEY = ['power-course', 'mcp-settings']

/**
 * 取得 MCP 整體設定
 *
 * 對應 GET /power-course/mcp/settings
 *
 * 此 hook 服務 Settings > AI tab，讀寫 MCP settings 中的
 * allow_update / allow_delete flag。MCP 後台管理 tab 已移除。
 *
 * 還沒成功讀到時 `settings` 為 undefined，不以預設值代替，
 * 否則呼叫端分不出「真的停用」與「讀取失敗」（Issue #438）。
 *
 * @param options         選項
 * @param options.enabled 是否發出請求；端點僅限 admin，未開啟 AI 頁籤時不需要請求
 */
export const useMcpSettings = ({ enabled = true } = {}) => {
	const apiUrl = useApiUrl('power-course')
	const queryResult = useCustom<TSettingsResponse>({
		url: `${apiUrl}/mcp/settings`,
		method: 'get',
		queryOptions: { enabled, queryKey: MCP_SETTINGS_QUERY_KEY },
		// 讀取失敗由 AI 頁籤內的錯誤訊息說明，不再另外跳通知
		errorNotification: false,
	})

	const settings: TMcpSettings | undefined = queryResult.data?.data?.data

	return {
		settings,
		isError: queryResult.isError,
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
	const queryClient = useQueryClient()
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
					errorNotification: getErrorNotification(
						__('Failed to save MCP settings', 'power-course'),
						{
							key: 'save-mcp-settings',
							loadingKey: 'save-mcp-settings',
							fallback: __('Please try again later', 'power-course'),
						}
					),
				},
				{
					onSuccess: () => {
						message.success({
							content: __('MCP settings saved', 'power-course'),
							key: 'save-mcp-settings',
						})
						// 先把存好的值寫進快取，之後重新讀取失敗時畫面才不會退回舊值
						queryClient.setQueryData<{ data: TSettingsResponse }>(
							MCP_SETTINGS_QUERY_KEY,
							(prev) =>
								prev && {
									...prev,
									data: {
										...prev.data,
										data: { ...prev.data.data, ...values },
									},
								}
						)
						onSuccess?.()
					},
				}
			)
		},
		[apiUrl, mutate, queryClient]
	)

	return { save, isLoading }
}
