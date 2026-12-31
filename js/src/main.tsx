import { StyleProvider } from '@ant-design/cssinjs'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { ConfigProvider } from 'antd'
import { EnvProvider, LocaleProvider } from 'antd-toolkit'
import { BunnyProvider } from 'antd-toolkit/refine'
import React from 'react'
import ReactDOM from 'react-dom/client'

// antd-toolkit 元件樣式（含 BlockNote + mantine static CSS）。
// BlockNote 0.51 + mantine 8 改用靜態 CSS 檔（不再 runtime 注入），
// 未載入會導致 BlockNoteDrawer 編輯器裸奔無樣式，故在入口顯式載入。
import 'antd-toolkit/style.css'
// 覆蓋修正：空塊 placeholder 定位（須在 antd-toolkit/style.css 之後載入）。
import '@/styles/blocknote-placeholder-fix.css'
import '@/styles/course-bundles-layout.css'
import '@/styles/edit-panel.css'
import '@/styles/course-list-rows.css'
import '@/styles/access-pass-form.css'
import '@/styles/email-send-condition.css'
import '@/styles/email-editor.css'
// 編輯頁頁籤黏著位置要讓出窄螢幕選單列（#343）
import '@/styles/sticky-tabs-offset.css'
import '@/styles/course-edit-header.css'
import '@/styles/course-price.css'
import '@/styles/student-table.css'
import '@/styles/assignment-table.css'
import '@/styles/slug-input.css'
import '@/styles/course-qa.css'
import '@/styles/analytics-filter.css'
import '@/styles/admin-primary-color.css'

import {
	APP1_SELECTOR,
	APP2_SELECTOR,
	env,
	getAntdLocale,
	getAntdToolkitLocale,
	LOCALE,
} from '@/utils'

import App1 from './App1'
import App2 from './App2'
import { TPlayerProps } from './App2/Player'

const queryClient = new QueryClient({
	defaultOptions: {
		queries: {
			refetchOnWindowFocus: false,
			retry: 0,
		},
	},
})

const { BUNNY_LIBRARY_ID, BUNNY_CDN_HOSTNAME, BUNNY_STREAM_API_KEY } = env

// 依 WordPress 當前語系（env.LOCALE）決定 antd-toolkit 內部元件的顯示語言。
const antdToolkitLocale = getAntdToolkitLocale(LOCALE)
// 同一個 WP 語系也決定 antd 內建元件（DatePicker / Table 空狀態 / Pagination 等）的文案。
const antdLocale = getAntdLocale(LOCALE)

const run = () => {
	const app1Nodes = document.querySelectorAll(APP1_SELECTOR)

	const mapping = [
		{
			els: app1Nodes,
			App: App1,
		},
	]

	mapping.forEach(({ els, App }) => {
		if (!!els) {
			els.forEach((el) => {
				ReactDOM.createRoot(el).render(
					<QueryClientProvider client={queryClient}>
						<StyleProvider hashPriority="low">
							<EnvProvider env={env}>
								<LocaleProvider locale={antdToolkitLocale}>
									<BunnyProvider
										bunny_library_id={BUNNY_LIBRARY_ID}
										bunny_cdn_hostname={BUNNY_CDN_HOSTNAME}
										bunny_stream_api_key={BUNNY_STREAM_API_KEY}
									>
										<ConfigProvider
											locale={antdLocale}
											theme={{
												token: {
													colorPrimary: '#1677ff',
													borderRadius: 6,
												},
												components: {
													Segmented: {
														itemSelectedBg: '#1677ff',
														itemSelectedColor: '#ffffff',
													},
												},
											}}
										>
											<App />
										</ConfigProvider>
									</BunnyProvider>
								</LocaleProvider>
							</EnvProvider>
						</StyleProvider>
					</QueryClientProvider>
				)
			})
		}
	})

	// 一個畫面可能會有多個 vidstack 元素
	const vidstackNodes = document.querySelectorAll(APP2_SELECTOR)
	vidstackNodes.forEach((vidstackNode) => {
		const dataset: TPlayerProps = vidstackNode.dataset || {}

		ReactDOM.createRoot(vidstackNode).render(
			<React.StrictMode>
				<App2 {...dataset} />
			</React.StrictMode>
		)
	})
}

// 修正 race condition：<script type="module" async> 若在 DOMContentLoaded 之後
// 才 evaluate，單純 addEventListener('DOMContentLoaded', ...) 會註冊但永遠不觸發，
// 導致 React app 靜默不 mount。這裡先檢查 readyState，已過 'loading' 就直接執行。
if (document.readyState === 'loading') {
	document.addEventListener('DOMContentLoaded', run)
} else {
	run()
}
