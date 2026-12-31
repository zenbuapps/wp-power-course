import { ExclamationCircleFilled } from '@ant-design/icons'
import { Edit, useForm } from '@refinedev/antd'
import { __, sprintf } from '@wordpress/i18n'
import { Form, Input, Switch, Space, Button, Typography } from 'antd'
import { toFormData, CopyText } from 'antd-toolkit'
import { memo, useEffect, useState } from 'react'

import { ChapterAssignments } from '@/components/chapters/Assignments'
import { EditorDrawer } from '@/components/editor/EditorDrawer'
import { VideoInput, VideoLength, FiSwitch } from '@/components/formItem'
import { EditPanelClose } from '@/components/general'
import { TChapterRecord } from '@/pages/admin/Courses/List/types'
import { decodeSlug, encodeSlug } from '@/utils'

const { Item } = Form
const { Text } = Typography

type TChapterEditProps = {
	record: TChapterRecord
	/** 關閉編輯面板（單欄時才看得到關閉鈕，#466） */
	onClose: () => void
}

const ChapterEditComponent = ({ record, onClose }: TChapterEditProps) => {
	const { id, name, permalink, slug, editor: initEditor } = record

	// 初始化資料
	const { formProps, form, saveButtonProps, mutation, onFinish } = useForm({
		action: 'edit',
		resource: 'chapters',
		dataProviderName: 'power-course',
		id,
		redirect: false,
		queryOptions: {
			enabled: false,
		},

		invalidates: ['list', 'detail'],
		warnWhenUnsavedChanges: true,
	})

	const watchStatus = Form.useWatch(['status'], form)
	const watchSlug = Form.useWatch(['slug'], form)

	// 有沒有還沒儲存的修改，關閉面板前用來決定要不要確認
	const [isDirty, setIsDirty] = useState(false)

	useEffect(() => {
		form.setFieldsValue(record)
	}, [record])

	// 將 [] 轉為 '[]'，例如，清除原本分類時，如果空的，前端會是 undefined，轉成 formData 時會遺失
	const handleOnFinish = (values: Partial<TChapterRecord>) => {
		// Issue #250：description（章節內容）由 EditorDrawer 專屬 API 更新；short_description
		// 亦非章節主表單可編輯欄位，但 form.setFieldsValue(record) 會把兩者一起載入表單。
		// 若隨主表單送出，會用頁面載入時的舊值覆蓋掉 Drawer 剛存的內容，故一併剔除不送。
		// @ts-ignore -- 刻意解構後不使用，僅用於從 rest 排除
		const { description, short_description, ...rest } = values
		onFinish(toFormData(rest))
			.then(() => setIsDirty(false))
			.catch(() => {
				// 儲存失敗的通知已由 Refine 顯示
			})
	}

	// 將 permalink 找出 slug 以外的剩餘字串
	const chapterUrl = permalink?.replace(`${slug}/`, '')

	return (
		<Edit
			resource="chapters"
			dataProviderName="power-course"
			recordItemId={id}
			breadcrumb={null}
			goBack={null}
			headerButtons={() => null}
			title={
				<div className="pl-4 flex items-baseline gap-1">
					{/* 名稱太長時以「…」收尾，滑鼠移上去看全名；編號固定顯示（#440） */}
					<Text
						ellipsis={{ tooltip: name }}
						style={{ minWidth: 0, font: 'inherit', color: 'inherit' }}
					>
						{sprintf(
							// translators: %s: 章節名稱
							__('Editing %s', 'power-course'),
							name
						)}
					</Text>
					<span className="text-gray-400 text-xs shrink-0">#{id}</span>
					<EditPanelClose isDirty={isDirty} onClose={onClose} />
				</div>
			}
			saveButtonProps={{
				...saveButtonProps,
				children: __('Save chapter', 'power-course'),
				icon: null,
				loading: mutation?.isLoading,
			}}
			footerButtonProps={{
				// 靠右排列；放不下時提示文字自己在上面一行，開關與按鈕不拆開（#440）
				style: {
					display: 'flex',
					justifyContent: 'flex-end',
					columnGap: 40,
					padding: '0 24px',
				},
			}}
			footerButtons={({ defaultButtons }) => (
				<>
					<div className="pc-chapter-save-hint text-red-500 font-bold">
						<ExclamationCircleFilled />{' '}
						{__(
							'Chapters and courses are saved separately. Please remember to save after editing.',
							'power-course'
						)}
					</div>

					<Space size={24}>
						<Switch
							checkedChildren={__('Publish', 'power-course')}
							unCheckedChildren={__('Draft', 'power-course')}
							value={watchStatus === 'publish'}
							onChange={(checked) => {
								form.setFieldValue(['status'], checked ? 'publish' : 'draft')
								setIsDirty(true)
							}}
						/>
						<Space.Compact>
							<Button
								color="default"
								variant="filled"
								href={permalink}
								target="_blank"
								className="!inline-flex"
							>
								{__('Preview', 'power-course')}
							</Button>
							{defaultButtons}
						</Space.Compact>
					</Space>
				</>
			)}
			wrapperProps={{
				style: {
					boxShadow: '0px 0px 16px 0px #ddd',
					paddingTop: '1rem',
					borderRadius: '0.5rem',
				},
			}}
		>
			<Form
				{...formProps}
				onFinish={handleOnFinish}
				onValuesChange={(changedValues, allValues) => {
					formProps.onValuesChange?.(changedValues, allValues)
					setIsDirty(true)
				}}
				layout="vertical"
			>
				<Item name={['name']} label={__('Chapter name', 'power-course')}>
					<Input allowClear />
				</Item>

				{/* 只在顯示時還原中文；沒改過的話，表單值與存檔內容維持原本的編碼（#481） */}
				<Item
					name={['slug']}
					label={__('Chapter URL', 'power-course')}
					getValueProps={(value) => ({ value: decodeSlug(value) })}
				>
					<Input
						className="pc-slug-input"
						allowClear
						addonBefore={
							<Text className="max-w-[25rem] text-left" ellipsis>
								{decodeSlug(chapterUrl)}
							</Text>
						}
						addonAfter={
							<CopyText text={`${chapterUrl}${encodeSlug(watchSlug)}`} />
						}
					/>
				</Item>

				<div className="mb-8">
					<EditorDrawer
						resource="chapters"
						dataProviderName="power-course"
						initialEditor={initEditor as 'power-editor' | 'elementor'}
						parseData={toFormData}
					/>
				</div>
				<div className="mb-6 max-w-[20rem]">
					<p className="mb-3">{__('Upload course content', 'power-course')}</p>
					<VideoInput name={['chapter_video']} />
				</div>
				<div className="mb-6 max-w-[20rem]">
					<p className="mb-3">{__('Course duration', 'power-course')}</p>
					<VideoLength name={['chapter_length']} />
				</div>

				<div className="mb-6 max-w-[20rem]">
					<FiSwitch
						formItemProps={{
							name: ['enable_comment'],
							label: __('Show comments', 'power-course'),
						}}
					/>
				</div>

				<Item name={['status']} hidden />
				<Item name={['depth']} hidden />
				<Item name={['id']} hidden />
			</Form>

			{/*
			  Issue #131：章節作業管理。
			  刻意放在章節主表單 </Form> 之外 —— 作業有自己的 REST 端點與表單 Modal，
			  與章節表單的儲存流程完全獨立，不應被章節的 onFinish 一起送出。
			*/}
			<ChapterAssignments chapterId={Number(id)} />
		</Edit>
	)
}

export const ChapterEdit = memo(ChapterEditComponent)
