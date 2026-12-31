import type { UseFormReturnType } from '@refinedev/antd'
import { useApiUrl, HttpError } from '@refinedev/core'
import { __ } from '@wordpress/i18n'
import { Alert, type FormInstance } from 'antd'
import type { FormApi, FormState } from 'final-form'
import { BlockManager, BasicType, IBlockData } from 'j7-easy-email-core'
import {
	IEmailTemplate,
	type EmailEditorProviderProps,
} from 'j7-easy-email-editor'
import type { ExtensionProps } from 'j7-easy-email-extensions'
import React, { memo, lazy, Suspense, useState } from 'react'

import { useEnv } from '@/hooks'
import type { TEmailRecord, TFormValues } from '@/pages/admin/Emails/types'
import { tryParseEmailContent } from '@/pages/admin/Emails/utils'

import { getEmailEditorLocale } from './locale'
import { useEditorZoom } from './useEditorZoom'
import { useIsPhone } from './useIsPhone'

const EmailEditor = lazy(() =>
	Promise.all([
		import('j7-easy-email-editor'),
		import('j7-easy-email-editor/lib/style.css'),
		import('j7-easy-email-extensions/lib/style.css'),

		// theme, If you need to change the theme, you can make a duplicate in https://arco.design/themes/design/1799/setting/base/Color
		import('@arco-themes/react-easy-email-theme/css/arco.css'),
	]).then(([module]) => ({
		default: module.EmailEditor,
	}))
)

/**
 * easy-email 把 `height`（EmailEditorProviderProps）與 `categories`
 * （ExtensionProps）宣告為 required，但本專案自始未傳這兩個 prop，
 * runtime 由套件內部處理，郵件編輯器功能一直正常。
 *
 * Issue #258 的沉浸式版面更是刻意讓高度交由宿主 CSS 收斂——傳入 height
 * 只會作用到右側屬性面板捲軸並覆寫外層 flex 佈局。
 *
 * 因此這裡只在型別上 Omit 掉這兩個 prop，runtime 行為完全不變；
 * 待上游改為 optional 後即可移除這兩個型別標註。
 */
const EmailEditorProvider = lazy(() =>
	import('j7-easy-email-editor').then((module) => ({
		default: module.EmailEditorProvider as React.FC<
			Omit<EmailEditorProviderProps, 'height'>
		>,
	}))
)

const StandardLayout = lazy(() =>
	import('j7-easy-email-extensions').then((module) => ({
		default: module.StandardLayout as React.FC<
			Omit<ExtensionProps, 'categories'>
		>,
	}))
)

// 參考必須固定：套件的 LanguageProvider 以它當 effect 依賴，每次 render 換新物件會讓編輯器一直重掛
const EDITOR_LOCALE = getEmailEditorLocale()

/** 全新信件的預設空白內容 */
export const initBlock: IBlockData = BlockManager.getBlockByType(
	BasicType.PAGE
)!.create({})

/**
 * 取得編輯器初始內容
 *
 * @return content = 解析後的內容（失敗時為預設空白 page）；
 *         parseFailed = DB 有內容但解析失敗（呼叫端須阻止靜默覆寫，避免下次儲存清空內容）
 */
function getInitContent(
	form: FormInstance,
	defaultBlock: IBlockData
): { content: IBlockData; parseFailed: boolean } {
	// 有可能是 物件 也可能是 stringify 的 字串 (初始化時)
	const raw = form.getFieldValue(['short_description'])

	// 全新信件（無內容）：使用預設空白 page
	if (!raw || ('string' === typeof raw && raw.trim() === '')) {
		return { content: defaultBlock, parseFailed: false }
	}

	const parsed = tryParseEmailContent(raw)
	if (!parsed) {
		return { content: defaultBlock, parseFailed: true }
	}
	return { content: parsed, parseFailed: false }
}

/**
 * TODO 模板套用
 */

/**
 * Easy Email Editor
 * @see https://github.com/zalify/easy-email-editor
 * @param {UseFormReturnType} props - UseFormReturnType
 * @return {JSX.Element}
 */
const CustomEmailEditor = (
	props: UseFormReturnType<
		TEmailRecord,
		HttpError,
		TFormValues,
		TEmailRecord,
		TEmailRecord,
		HttpError
	>
) => {
	const { form, query } = props

	const { content: initContent, parseFailed } = query?.isSuccess
		? getInitContent(form, initBlock)
		: { content: initBlock, parseFailed: false }

	const initialValues: IEmailTemplate = query?.isSuccess
		? {
				subject: form.getFieldValue(['subject']),
				subTitle: '',
				content: initContent,
			}
		: {
				subject: '',
				subTitle: '',
				content: initBlock,
			}

	const apiUrl = useApiUrl('power-course')

	const { AXIOS_INSTANCE } = useEnv()

	// 視窗寬度不足時縮小整個編輯器與左右側欄，三欄都留在卡片內
	const {
		wrapRef,
		className: zoomClassName,
		style: zoomStyle,
	} = useEditorZoom()

	// 手機放不下三欄，改為提示。開過編輯器後才縮窄（例如轉向）時只隱藏、不卸載，保留復原紀錄；
	// 沒開過就不掛載，表單維持 DB 取回的內容，儲存其他設定不會動到信件內容
	const isPhone = useIsPhone()
	const [isEditorMounted, setIsEditorMounted] = useState(!isPhone)
	if (!isPhone && !isEditorMounted) {
		setIsEditorMounted(true)
	}

	const phoneNotice = isPhone && (
		<Alert
			type="info"
			showIcon
			message={__(
				'Please edit the email content on a computer',
				'power-course'
			)}
			description={__(
				'The screen is too narrow to show the editor. You can still change the settings above and save; the email content stays the same.',
				'power-course'
			)}
		/>
	)

	if (!isEditorMounted) {
		return <>{phoneNotice}</>
	}

	const editor = (
		<Suspense
			fallback={
				<div className="w-full h-full flex justify-center items-center">
					Loading...
				</div>
			}
		>
			<EmailEditorProvider
				data={initialValues}
				dashed={false}
				locale={EDITOR_LOCALE}
				onUploadImage={async (file) => {
					const res = await AXIOS_INSTANCE.post(
						`${apiUrl}/upload`,
						{
							files: file,
						},
						{
							headers: {
								'Content-Type': 'multipart/form-data;',
							},
						}
					)
					return res?.data?.data?.url
				}}
			>
				{(
					formState: FormState<IEmailTemplate>,
					_helper: FormApi<IEmailTemplate, Partial<IEmailTemplate>>
				) => {
					// parse 失敗時，在用戶實際改動編輯器（dirty）之前不要覆寫 form 欄位，
					// 保住 DB 內既有字串，避免下一次儲存把空白內容寫回 → 資料永久遺失
					if (!parseFailed || formState?.dirty) {
						form.setFieldValue(
							['short_description'],
							formState?.values?.content
						)
					}
					return (
						<>
							{parseFailed && !formState?.dirty && (
								<Alert
									className="mb-4"
									type="error"
									showIcon
									message={__(
										'Existing email content could not be parsed',
										'power-course'
									)}
									description={__(
										'The saved content is corrupted and cannot be displayed. Saving now will NOT overwrite the original data unless you edit the content below. Please contact support if you need to recover it.',
										'power-course'
									)}
								/>
							)}
							<div ref={wrapRef} className="overflow-hidden">
								<div className={zoomClassName} style={zoomStyle}>
									<StandardLayout showSourceCode={false}>
										<EmailEditor />
									</StandardLayout>
								</div>
							</div>
						</>
					)
				}}
			</EmailEditorProvider>
		</Suspense>
	)

	return (
		<>
			{phoneNotice}
			<div style={{ display: isPhone ? 'none' : undefined }}>{editor}</div>
		</>
	)
}

export default memo(CustomEmailEditor)
