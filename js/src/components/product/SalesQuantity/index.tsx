import { Tooltip, Typography } from 'antd'
import { FC } from 'react'

import { getSalesTier } from '../ProductTotalSales'

/**
 * 銷售數量（件數），給課程列表與課程存取綁定用（Issue #480）
 *
 * 一般數字用一般文字色，0 用灰字；熱銷程度只放在提示文字。
 */
export const SalesQuantity: FC<{
	value?: number
	/** 同類商品的最高銷售數量，用來換算熱銷程度 */
	max?: number
}> = ({ value, max = 0 }) => {
	if (undefined === value) return null
	if (!Number(value))
		return <Typography.Text type="secondary">0</Typography.Text>

	return (
		<Tooltip title={getSalesTier(value, max).label}>
			<Typography.Text>{value}</Typography.Text>
		</Tooltip>
	)
}
