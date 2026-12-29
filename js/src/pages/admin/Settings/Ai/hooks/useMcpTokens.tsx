import { useCustom, useApiUrl, useCustomMutation } from '@refinedev/core'
import { useQueryClient } from '@tanstack/react-query'
import { __ } from '@wordpress/i18n'
import { message } from 'antd'
import { useCallback } from 'react'

import {
	TMcpToken,
	TMcpTokenCreateResponse,
	TMcpTokenRevealResponse,
} from '@/types/mcp'
import { getErrorNotification } from '@/utils'

type TTokensResponse = {
	code: string
	data: TMcpToken[]
	message: string
}

type TTokenCreateApiResponse = {
	code: string
	data: TMcpTokenCreateResponse
	message: string
}

type TTokenRevealApiResponse = {
	code: string
	data: TMcpTokenRevealResponse
	message: string
}

/** 建立 Token 時送出的欄位（Issue #230） */
export type TCreateTokenValues = {
	name: string
	/** 有效天數；不帶＝永不過期 */
	expires_days?: number
}

const TOKEN_QUERY_KEY = 'mcp-tokens'

/**
 * 取得 MCP Token 列表（只含當前登入管理員自己的，Issue #230）
 *
 * 對應 GET /power-course/mcp/tokens
 */
export const useMcpTokens = () => {
	const apiUrl = useApiUrl('power-course')
	const queryResult = useCustom<TTokensResponse>({
		url: `${apiUrl}/mcp/tokens`,
		method: 'get',
		queryOptions: {
			queryKey: [TOKEN_QUERY_KEY],
		},
	})

	const tokens: TMcpToken[] = queryResult.data?.data?.data ?? []

	return {
		tokens,
		isLoading: queryResult.isLoading,
		isFetching: queryResult.isFetching,
		refetch: queryResult.refetch,
	}
}

/**
 * 建立 MCP Token（Issue #230）
 *
 * 對應 POST /power-course/mcp/tokens
 * 回傳包含明文 token（僅此一次）。
 */
export const useCreateMcpToken = () => {
	const apiUrl = useApiUrl('power-course')
	const { mutate, isLoading } = useCustomMutation<TTokenCreateApiResponse>()
	const queryClient = useQueryClient()

	const create = useCallback(
		(
			values: TCreateTokenValues,
			onSuccess?: (response: TMcpTokenCreateResponse) => void
		) => {
			message.loading({
				content: __('Creating token…', 'power-course'),
				duration: 0,
				key: 'create-mcp-token',
			})
			mutate(
				{
					url: `${apiUrl}/mcp/tokens`,
					method: 'post',
					values,
					errorNotification: getErrorNotification(
						__('Failed to create token', 'power-course'),
						{
							key: 'create-mcp-token',
							loadingKey: 'create-mcp-token',
							fallback: __('Please try again later', 'power-course'),
						}
					),
				},
				{
					onSuccess: (response) => {
						message.success({
							content: __('Token created', 'power-course'),
							key: 'create-mcp-token',
						})
						void queryClient.invalidateQueries([TOKEN_QUERY_KEY])
						const payload = response?.data?.data
						if (payload) {
							onSuccess?.(payload)
						}
					},
				}
			)
		},
		[apiUrl, mutate, queryClient]
	)

	return { create, isLoading }
}

/**
 * 撤銷（刪除）MCP Token（Issue #230）
 *
 * 對應 DELETE /power-course/mcp/tokens/{id}
 */
export const useRevokeMcpToken = () => {
	const apiUrl = useApiUrl('power-course')
	const { mutate, isLoading } = useCustomMutation()
	const queryClient = useQueryClient()

	const revoke = useCallback(
		(id: number, onSuccess?: () => void) => {
			message.loading({
				content: __('Revoking…', 'power-course'),
				duration: 0,
				key: `revoke-mcp-token-${id}`,
			})
			mutate(
				{
					url: `${apiUrl}/mcp/tokens/${id}`,
					method: 'delete',
					values: {},
					errorNotification: getErrorNotification(
						__('Failed to revoke token', 'power-course'),
						{
							key: `revoke-mcp-token-${id}`,
							loadingKey: `revoke-mcp-token-${id}`,
							fallback: __('Please try again later', 'power-course'),
						}
					),
				},
				{
					onSuccess: () => {
						message.success({
							content: __('Token revoked', 'power-course'),
							key: `revoke-mcp-token-${id}`,
						})
						void queryClient.invalidateQueries([TOKEN_QUERY_KEY])
						onSuccess?.()
					},
				}
			)
		},
		[apiUrl, mutate, queryClient]
	)

	return { revoke, isLoading }
}

/**
 * 查看（取得明文）MCP Token（Issue #230）
 *
 * 對應 GET /power-course/mcp/tokens/{id}/reveal（owner-only）。
 * 採 on-demand（點按鈕才觸發）模式：以 useCustom 建立預設停用的查詢，
 * 呼叫 reveal() 時才 refetch，成功後將明文 token 回傳給呼叫端開啟 PlaintextTokenModal。
 *
 * @param tokenId 要查看的 Token ID（來自列表該列，穩定不變）
 */
export const useRevealMcpToken = (tokenId: number) => {
	const apiUrl = useApiUrl('power-course')
	const { refetch, isFetching } = useCustom<TTokenRevealApiResponse>({
		url: `${apiUrl}/mcp/tokens/${tokenId}/reveal`,
		method: 'get',
		errorNotification: getErrorNotification(
			__('Failed to load token', 'power-course'),
			{
				key: `reveal-mcp-token-${tokenId}`,
				loadingKey: `reveal-mcp-token-${tokenId}`,
			}
		),
		queryOptions: {
			queryKey: [TOKEN_QUERY_KEY, tokenId, 'reveal'],
			enabled: false,
			retry: false,
			// 永遠重新抓取，確保每次查看都取得最新明文
			cacheTime: 0,
		},
	})

	const reveal = useCallback(
		(onSuccess?: (response: TMcpTokenRevealResponse) => void) => {
			const key = `reveal-mcp-token-${tokenId}`
			message.loading({
				content: __('Loading token…', 'power-course'),
				duration: 0,
				key,
			})
			void refetch().then((result) => {
				// 請求失敗的通知由 errorNotification 顯示
				if (result.isError) return

				const payload = result.data?.data?.data
				if (!payload) {
					message.error({
						content: __('Failed to load token', 'power-course'),
						key,
					})
					return
				}
				message.destroy(key)
				onSuccess?.(payload)
			})
		},
		[refetch, tokenId]
	)

	return { reveal, isLoading: isFetching }
}
