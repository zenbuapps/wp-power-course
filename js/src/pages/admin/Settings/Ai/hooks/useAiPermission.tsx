import { useCallback, useState } from 'react'

import { TMcpSettings } from '@/types/mcp'

import { useMcpSettings, useSaveMcpSettings } from './useMcpSettings'

type TPermissionDraft = Partial<
	Pick<TMcpSettings, 'allow_update' | 'allow_delete'>
>

/**
 * AI 權限（允許修改 / 允許刪除）的編輯狀態與儲存（Issue #438）
 *
 * 狀態放在設定頁而不是 AI 頁籤裡：頁首唯一一顆「儲存」要能送出這裡的變更。
 * AI 權限走獨立端點（POST mcp/settings），與其他頁籤的 POST settings 互不影響。
 *
 * 只記使用者改過的欄位（draft），其餘一律以伺服器讀到的值為準；
 * 還沒成功讀到之前沒有可信的值，不能編輯也不能儲存，避免把已開啟的權限存成停用。
 *
 * @param options         選項
 * @param options.enabled 是否載入設定，AI 頁籤打開過才需要
 */
export const useAiPermission = ({ enabled }: { enabled: boolean }) => {
	const { settings, isFetching, isError, refetch } = useMcpSettings({
		enabled,
	})
	const { save, isLoading: isSaving } = useSaveMcpSettings()

	const [draft, setDraft] = useState<TPermissionDraft>({})

	const isLoaded = !!settings
	const isDirty = Object.keys(draft).length > 0

	const handleAllowUpdateChange = useCallback((next: boolean) => {
		setDraft((prev) => ({ ...prev, allow_update: next }))
	}, [])

	const handleAllowDeleteChange = useCallback((next: boolean) => {
		setDraft((prev) => ({ ...prev, allow_delete: next }))
	}, [])

	const allowUpdate = draft.allow_update ?? settings?.allow_update ?? false
	const allowDelete = draft.allow_delete ?? settings?.allow_delete ?? false

	const handleSave = () => {
		if (!settings || !isDirty) {
			return
		}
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
			setDraft({})
			refetch()
		})
	}

	return {
		allowUpdate,
		allowDelete,
		isLoaded,
		isFetching,
		// 讀取失敗；曾經讀到過時 isLoaded 仍為 true，畫面沿用上次的值
		isLoadFailed: isError || (!isLoaded && !isFetching),
		isSaving,
		isDirty,
		canSave: isLoaded && isDirty,
		reload: refetch,
		handleAllowUpdateChange,
		handleAllowDeleteChange,
		handleSave,
	}
}

export type TAiPermission = ReturnType<typeof useAiPermission>
