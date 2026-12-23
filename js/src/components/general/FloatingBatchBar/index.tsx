import { CloseOutlined } from '@ant-design/icons'
import { __, _n, sprintf } from '@wordpress/i18n'
import { Button, Tooltip } from 'antd'
import { memo, ReactNode } from 'react'
import { createPortal } from 'react-dom'

/** 批次列的高度預留（px），讓表格底部的分頁不會被浮動列蓋住 */
const BAR_SPACER_HEIGHT = 80

type TFloatingBatchBarProps = {
	/** 已勾選筆數，0 時整個元件不渲染 */
	selectedCount: number
	/** 清除選取 */
	onClear: () => void
	/** 批次動作按鈕 */
	children?: ReactNode
}

/**
 * 勾選列表後才從視窗底部浮出的批次操作列（#347）
 *
 * - 未勾選時不渲染任何東西，不佔版面
 * - 以 fixed 定位渲染到 document.body，出現 / 消失都不推擠表格
 * - 在原位置留一塊同高的空白，避免浮動列蓋住表格底部的分頁
 * - Powerhouse 的 Tailwind class 都限定在 `#tw` 底下，portal 到 body 吃不到，所以版面一律用 inline style
 */
const FloatingBatchBarComponent = ({
	selectedCount,
	onClear,
	children,
}: TFloatingBatchBarProps) => {
	if (selectedCount <= 0) {
		return null
	}

	const bar = (
		<div
			className="pc-floating-batch-bar"
			style={{
				pointerEvents: 'none',
				position: 'fixed',
				left: 0,
				right: 0,
				bottom: 16,
				zIndex: 999, // 低於 antd Modal / Popconfirm（1000+），批次列開的彈窗才蓋得住它
				display: 'flex',
				justifyContent: 'center',
				padding: '0 16px',
			}}
		>
			<div
				role="toolbar"
				aria-label={__('Batch actions', 'power-course')}
				style={{
					pointerEvents: 'auto',
					display: 'flex',
					flexWrap: 'wrap',
					alignItems: 'center',
					gap: '8px 12px',
					maxWidth: '100%',
					padding: '10px 16px',
					background: '#fff',
					border: '1px solid #e5e7eb',
					borderRadius: 8,
					boxShadow:
						'0 10px 15px -3px rgba(0,0,0,.1), 0 4px 6px -4px rgba(0,0,0,.1)',
				}}
			>
				<div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
					<span style={{ whiteSpace: 'nowrap', fontWeight: 500 }}>
						{sprintf(
							// translators: %d: 已勾選的筆數
							_n('%d selected', '%d selected', selectedCount, 'power-course'),
							selectedCount
						)}
					</span>
					<Tooltip title={__('Clear selection', 'power-course')}>
						<Button
							type="text"
							size="small"
							icon={<CloseOutlined />}
							aria-label={__('Clear selection', 'power-course')}
							onClick={onClear}
						/>
					</Tooltip>
				</div>
				{children && (
					<div
						style={{
							display: 'flex',
							flexWrap: 'wrap',
							alignItems: 'center',
							gap: 8,
						}}
					>
						{children}
					</div>
				)}
			</div>
		</div>
	)

	return (
		<>
			<div aria-hidden style={{ height: BAR_SPACER_HEIGHT }} />
			{createPortal(bar, document.body)}
		</>
	)
}

export const FloatingBatchBar = memo(FloatingBatchBarComponent)
