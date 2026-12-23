import { EllipsisOutlined } from '@ant-design/icons'
import { useWindowSize } from '@uidotdev/usehooks'
import { __ } from '@wordpress/i18n'
import { Button, Dropdown, MenuProps, Tooltip } from 'antd'
import { memo, ReactNode } from 'react'

/** 低於此寬度只顯示圖示（仍保留 aria-label 與 tooltip） */
const ICON_ONLY_BELOW = 1280

export type TRowAction = {
	key: string
	label: string
	icon: ReactNode
	/** 有 href 時渲染成連結 */
	href?: string
	/** 連結開新分頁 */
	external?: boolean
	onClick?: () => void
	disabled?: boolean
	/** disabled 時的原因（tooltip 顯示），沒有就顯示 label */
	disabledReason?: string
	loading?: boolean
}

export type TRowMenuAction = {
	key: string
	label: string
	icon?: ReactNode
	/** 刪除類動作：紅字 */
	danger?: boolean
	disabled?: boolean
	onClick: () => void
}

type TRowActionsProps = {
	/** 外露的主要動作（依序：編輯 → 前台 → …），帶文字 */
	actions: TRowAction[]
	/** 收進「⋯」選單的次要動作（複製、停用、刪除…） */
	menuActions?: TRowMenuAction[]
}

/**
 * 表格列操作欄（#344）
 *
 * 主要動作外露且帶文字，次要動作收進「⋯」選單；窄於 1280 只顯示圖示。
 */
const RowActionsComponent = ({
	actions,
	menuActions = [],
}: TRowActionsProps) => {
	const { width } = useWindowSize()
	const iconOnly = !!width && width < ICON_ONLY_BELOW

	const menuItems: MenuProps['items'] = menuActions.map((action) => ({
		key: action.key,
		label: action.label,
		icon: action.icon,
		danger: action.danger,
		disabled: action.disabled,
		onClick: action.onClick,
	}))

	return (
		<div className="pc-row-actions flex items-center justify-center gap-1">
			{actions.map((action) => {
				// tooltip：disabled 時說明原因；只有圖示時補上文字
				let tooltip: string | undefined
				if (action.disabled && action.disabledReason) {
					tooltip = action.disabledReason
				} else if (iconOnly) {
					tooltip = action.label
				}
				const linkProps = action.href
					? {
							href: action.href,
							...(action.external
								? { target: '_blank', rel: 'noreferrer' }
								: {}),
						}
					: {}
				return (
					<Tooltip key={action.key} title={tooltip}>
						<Button
							size="small"
							type="text"
							icon={action.icon}
							aria-label={action.label}
							title={iconOnly ? undefined : action.label}
							disabled={action.disabled}
							loading={action.loading}
							onClick={action.onClick}
							{...linkProps}
						>
							{iconOnly ? null : action.label}
						</Button>
					</Tooltip>
				)
			})}
			{menuItems.length > 0 && (
				<Dropdown menu={{ items: menuItems }} trigger={['click']}>
					<Button
						size="small"
						type="text"
						icon={<EllipsisOutlined />}
						aria-label={__('More actions', 'power-course')}
						title={__('More actions', 'power-course')}
					/>
				</Dropdown>
			)}
		</div>
	)
}

export const RowActions = memo(RowActionsComponent)
