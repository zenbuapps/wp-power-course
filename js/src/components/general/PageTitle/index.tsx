import { Typography } from 'antd'
import { memo } from 'react'

type TPageTitleProps = {
	/** 頁面標題 */
	title: string
	/** 標題下方的一行說明 */
	description?: string
}

/**
 * 列表頁頁首標題（標題＋一行說明）
 *
 * 傳給 Refine `<List title={...} />`。Refine 的 PageHeader 只在 title 是字串時才包 h4，
 * 傳 ReactNode 就原樣渲染，所以這裡自己輸出與 Refine 相同 class 的 h4，
 * 讓有說明與沒說明的頁首字級、位置一致。
 */
const PageTitleComponent = ({ title, description }: TPageTitleProps) => (
	<div>
		<Typography.Title
			level={4}
			className="refine-pageHeader-title"
			style={{ marginBottom: 0 }}
		>
			{title}
		</Typography.Title>
		{description && (
			<Typography.Text
				type="secondary"
				className="text-sm font-normal leading-5 whitespace-normal"
			>
				{description}
			</Typography.Text>
		)}
	</div>
)

export const PageTitle = memo(PageTitleComponent)
