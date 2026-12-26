import { BarsOutlined, CloseOutlined } from '@ant-design/icons'
import {
	ThemedLayoutContextProvider,
	useThemedLayoutContext,
	type RefineThemedLayoutV2Props,
} from '@refinedev/antd'
import { __ } from '@wordpress/i18n'
import { Button, Grid, Layout as AntdLayout, theme } from 'antd'
import React from 'react'

import { MOBILE_HEADER_HEIGHT } from './constants'
import { ThemedHeaderV2 as DefaultHeader } from './header'
import { ThemedSiderV2 as DefaultSider } from './sider'

/**
 * 手機 / 平板（< lg，側欄收成抽屜時）的頁首列。
 * 側欄開關放在這裡：關閉時顯示 ☰、開啟時同一顆變 ✕；
 * 側欄抽屜開著時 z-index 高於 Drawer 遮罩，☰ / ✕ 仍點得到（Issue #346）；
 * 平常低於 Drawer（1000），內容抽屜打開時標題與 ✕ 才不會被本列蓋住（Issue #412）。
 */
const MobileHeader: React.FC = () => {
	const { token } = theme.useToken()
	const { mobileSiderOpen, setMobileSiderOpen } = useThemedLayoutContext()

	return (
		<div
			// 頁內其他黏著列（如設定頁頂部列）會讀這個屬性的高度，避免被本列蓋住
			data-pc-sticky-header=""
			style={{
				position: 'sticky',
				top: 0,
				zIndex: mobileSiderOpen ? 1001 : 999,
				height: MOBILE_HEADER_HEIGHT,
				display: 'flex',
				alignItems: 'center',
				padding: '0 8px',
				backgroundColor: token.colorBgContainer,
				borderBottom: `1px solid ${token.colorBorderSecondary}`,
			}}
		>
			<Button
				type="text"
				size="large"
				aria-expanded={mobileSiderOpen}
				aria-label={
					mobileSiderOpen
						? __('Close menu', 'power-course')
						: __('Open menu', 'power-course')
				}
				onClick={() => setMobileSiderOpen(!mobileSiderOpen)}
				icon={mobileSiderOpen ? <CloseOutlined /> : <BarsOutlined />}
			/>
		</div>
	)
}

export const ThemedLayoutV2: React.FC<RefineThemedLayoutV2Props> = ({
	children,
	Header,
	Sider,
	Title,
	Footer,
	OffLayoutArea,
	initialSiderCollapsed,
}) => {
	const breakpoint = Grid.useBreakpoint()
	const SiderToRender = Sider ?? DefaultSider
	const HeaderToRender = Header ?? DefaultHeader
	const isSmall = typeof breakpoint.sm === 'undefined' ? true : breakpoint.sm
	const hasSider = !!SiderToRender({ Title })
	// 與 sider.tsx 的 isMobile 判斷一致：< lg 時側欄是抽屜
	const isMobile = typeof breakpoint.lg === 'undefined' ? false : !breakpoint.lg

	return (
		<ThemedLayoutContextProvider initialSiderCollapsed={initialSiderCollapsed}>
			<AntdLayout style={{ minHeight: '100vh' }} hasSider={hasSider}>
				<SiderToRender Title={Title} />
				<AntdLayout>
					{hasSider && isMobile && <MobileHeader />}
					<HeaderToRender />
					<AntdLayout.Content>
						<div
							style={{
								minHeight: 360,
								padding: isSmall ? 24 : 12,
							}}
						>
							{children}
						</div>
						{OffLayoutArea && <OffLayoutArea />}
					</AntdLayout.Content>
					{Footer && <Footer />}
				</AntdLayout>
			</AntdLayout>
		</ThemedLayoutContextProvider>
	)
}
