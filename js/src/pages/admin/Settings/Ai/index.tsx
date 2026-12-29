import { __ } from '@wordpress/i18n'
import { Alert, Card, Spin } from 'antd'
import { memo } from 'react'

import type { TAiPermission } from './hooks/useAiPermission'
import { PermissionControl } from './PermissionControl'
import { TokensList } from './Tokens'

/**
 * AI 設定 Tab（Issue #217）
 *
 * 集中管理 AI 相關功能的安全設定，目前提供：
 *  - MCP 權限控制（允許修改 / 允許刪除）
 *
 * 編輯狀態由設定頁持有（useAiPermission），由頁首唯一一顆「儲存」送出（Issue #438）。
 */
const Ai = ({ permission }: { permission: TAiPermission }) => {
	const {
		allowUpdate,
		allowDelete,
		isLoading,
		isSaving,
		isDirty,
		handleAllowUpdateChange,
		handleAllowDeleteChange,
	} = permission

	if (isLoading) {
		return (
			<div className="flex justify-center py-16">
				<Spin />
			</div>
		)
	}

	return (
		<div className="flex flex-col gap-6 max-w-[960px]">
			<Alert
				type="info"
				showIcon
				message={__('AI permission settings', 'power-course')}
				description={__(
					'Control what AI can do via MCP tools. Read access is always allowed; modify and delete must be enabled explicitly.',
					'power-course'
				)}
			/>

			<Card>
				<PermissionControl
					allowUpdate={allowUpdate}
					allowDelete={allowDelete}
					onAllowUpdateChange={handleAllowUpdateChange}
					onAllowDeleteChange={handleAllowDeleteChange}
					disabled={isSaving}
				/>

				{isDirty && (
					<div className="mt-4 text-xs text-orange-500">
						{__('Unsaved changes', 'power-course')}
					</div>
				)}
			</Card>

			<Card title={__('MCP token management', 'power-course')}>
				<TokensList />
			</Card>
		</div>
	)
}

export default memo(Ai)
