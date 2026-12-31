import { DeleteOutlined, EyeOutlined } from '@ant-design/icons'
import { __, sprintf } from '@wordpress/i18n'
import { Modal } from 'antd'
import { memo } from 'react'

import { RowActions } from '@/components/general'
import { TMcpToken } from '@/types/mcp'

import { useRevealMcpToken, useRevokeMcpToken } from '../hooks/useMcpTokens'

type TTokenRowActionsProps = {
	record: TMcpToken
	/** 成功取得明文後回傳給父層開啟 PlaintextTokenModal */
	onRevealed: (token: string, name: string) => void
}

/**
 * MCP Token 列表操作欄（#494）
 *
 * 外露「檢視」（點擊後才取得明文，Issue #230）；「⋯」選單內放紅字「撤銷」（先確認）。
 */
const TokenRowActionsComponent = ({
	record,
	onRevealed,
}: TTokenRowActionsProps) => {
	const { reveal, isLoading: isRevealing } = useRevealMcpToken(record.id)
	const { revoke, isLoading: isRevoking } = useRevokeMcpToken()

	const confirmRevoke = () => {
		Modal.confirm({
			title: __('Revoke this token?', 'power-course'),
			content: sprintf(
				// translators: %s: Token 名稱
				__(
					'Revoking “%s” will immediately invalidate any AI client using it. This cannot be undone.',
					'power-course'
				),
				record.name
			),
			okText: __('Confirm revoke', 'power-course'),
			cancelText: __('Cancel', 'power-course'),
			okButtonProps: { danger: true },
			onOk: () => revoke(record.id),
		})
	}

	return (
		<RowActions
			actions={[
				{
					key: 'view',
					label: __('View', 'power-course'),
					icon: <EyeOutlined />,
					loading: isRevealing,
					onClick: () =>
						reveal((response) => onRevealed(response.token, response.name)),
				},
			]}
			menuActions={[
				{
					key: 'revoke',
					label: __('Revoke', 'power-course'),
					icon: <DeleteOutlined />,
					danger: true,
					disabled: isRevoking,
					onClick: confirmRevoke,
				},
			]}
		/>
	)
}

export const TokenRowActions = memo(TokenRowActionsComponent)
