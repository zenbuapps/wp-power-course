import { useCallback, useEffect, useState } from 'react'

import { TMcpSettings } from '@/types/mcp'

import { useMcpSettings, useSaveMcpSettings } from './useMcpSettings'

/**
 * AI 權限（允許修改 / 允許刪除）的編輯狀態與儲存（Issue #438）
 *
 * 狀態放在設定頁而不是 AI 頁籤裡：頁首唯一一顆「儲存」要能送出這裡的變更。
 * AI 權限走獨立端點（POST mcp/settings），與其他頁籤的 POST settings 互不影響。
 *
 * @param options         選項
 * @param options.enabled 是否載入設定，AI 頁籤打開過才需要
 */
export const useAiPermission = ({ enabled }: { enabled: boolean }) => {
	const { settings, isLoading, isFetching, refetch } = useMcpSettings({
		enabled,
	})
	const { save, isLoading: isSaving } = useSaveMcpSettings()

	const [allowUpdate, setAllowUpdate] = useState<boolean>(false)
	const [allowDelete, setAllowDelete] = useState<boolean>(false)
	const [isDirty, setIsDirty] = useState<boolean>(false)

	useEffect(() => {
		if (isFetching) {
			return
		}
		setAllowUpdate(settings.allow_update ?? false)
		setAllowDelete(settings.allow_delete ?? false)
		setIsDirty(false)
	}, [isFetching, settings.allow_update, settings.allow_delete])

	const handleAllowUpdateChange = useCallback((next: boolean) => {
		setAllowUpdate(next)
		setIsDirty(true)
	}, [])

	const handleAllowDeleteChange = useCallback((next: boolean) => {
		setAllowDelete(next)
		setIsDirty(true)
	}, [])

	const handleSave = () => {
		// 一併送出 enabled / enabled_categories / rate_limit 已知值，
		// 防止未來後端改為 PUT 全替換語意時破裂
		const values: TMcpSettings = {
			enabled: settings.enabled,
			enabled_categories: settings.enabled_categories,
			...(typeof settings.rate_limit === 'number'
				? { rate_limit: settings.rate_limit }
				: {}),
			allow_update: allowUpdate,
			allow_delete: allowDelete,
		}
		save(values, () => {
			setIsDirty(false)
			refetch()
		})
	}

	return {
		allowUpdate,
		allowDelete,
		isLoading,
		isSaving,
		isDirty,
		handleAllowUpdateChange,
		handleAllowDeleteChange,
		handleSave,
	}
}

export type TAiPermission = ReturnType<typeof useAiPermission>
