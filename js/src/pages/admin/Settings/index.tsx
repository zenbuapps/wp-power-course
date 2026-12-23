import { __ } from '@wordpress/i18n'
import { Form, Button, Tabs, TabsProps, Spin, theme } from 'antd'
import { lazy, memo, Suspense } from 'react'

import { PageTitle } from '@/components/general'
import { useStickyTop } from '@/hooks'
import { IS_ADMIN } from '@/utils/env'

import Appearance from './Appearance'
import AutoGrant from './AutoGrant'
import General from './General'
import useSave from './hooks/useSave'
import useSettings from './hooks/useSettings'

const AiTab = lazy(() => import('./Ai'))

const AiTabLoader = () => (
	<Suspense
		fallback={
			<div className="flex justify-center py-16">
				<Spin />
			</div>
		}
	>
		<AiTab />
	</Suspense>
)

/**
 * 取得 Settings 頁的 tab 清單。
 * AI Tab 僅對 admin 顯示（Issue #221）：當 IS_ADMIN 為 false 時，
 * AI Tab key 完全不存在於 items 陣列，React 不會 mount AiTabLoader，
 * 也不會 trigger lazy import('./Ai') —— DOM 上完全消失。
 *
 * UI 隱藏僅作 UX 改善，真正的權限執行點仍是後端 REST permission_callback。
 *
 * 未來新增其他敏感 tab 時，建議直接使用 `<RoleGate>` 元件包裹 children，
 * 而不是再寫一份 `IS_ADMIN` 條件 push，避免兩條判定路徑分歧。
 * 範例：`<RoleGate capability="admin"><SecretTab /></RoleGate>`
 */
const getItems = (): TabsProps['items'] => {
	const items: NonNullable<TabsProps['items']> = [
		{
			key: 'general',
			label: __('General settings', 'power-course'),
			children: <General />,
		},
		{
			key: 'appearance',
			label: __('Appearance settings', 'power-course'),
			children: <Appearance />,
		},
		{
			key: 'auto-grant',
			label: __('Auto-grant', 'power-course'),
			children: <AutoGrant />,
		},
	]

	if (IS_ADMIN) {
		items.push({
			key: 'ai',
			label: __('AI', 'power-course'),
			children: <AiTabLoader />,
		})
	}

	return items
}

const Settings = () => {
	const [form] = Form.useForm()
	const { handleSave, mutation } = useSave({ form })
	const { isLoading: isSaveLoading } = mutation
	const { isLoading: isGetLoading } = useSettings({ form })
	const stickyTop = useStickyTop()
	const { token } = theme.useToken()

	return (
		<Form layout="vertical" form={form} onFinish={handleSave}>
			{/* 頂部黏著列：標題＋說明，右側唯一一顆儲存；頁籤在下方跟著內容捲動（#349） */}
			<div
				className="sticky flex items-center justify-between gap-4 py-3 mb-2"
				style={{
					top: stickyTop,
					// 頁內有 z-20 的元素（外觀設定的示意圖），要蓋過它；仍低於 antd 浮層（1000+）
					zIndex: 100,
					backgroundColor: token.colorBgLayout,
				}}
			>
				<PageTitle
					title={__('Settings', 'power-course')}
					description={__(
						'Site-wide options for courses, the classroom, auto-grant and AI.',
						'power-course'
					)}
				/>
				<Button
					type="primary"
					htmlType="submit"
					loading={isSaveLoading}
					disabled={isGetLoading}
				>
					{__('Save', 'power-course')}
				</Button>
			</div>
			<Tabs defaultActiveKey="general" items={getItems()} />
		</Form>
	)
}

export default memo(Settings)
