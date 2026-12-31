import { PlusOutlined, EyeOutlined, CloseOutlined } from '@ant-design/icons'
import { __ } from '@wordpress/i18n'
import { Form, Input, Select, Image, FormProps, FormInstance } from 'antd'
import {
	CopyText,
	defaultSelectProps,
	BlockNoteDrawer,
	defaultImage,
} from 'antd-toolkit'
import {
	TImage,
	MediaLibraryModal,
	useMediaLibraryModal,
} from 'antd-toolkit/wp'
import { memo, useEffect, useState } from 'react'

import { EditorDrawer } from '@/components/editor/EditorDrawer'
import {
	FiSwitch,
	VideoInput,
	TrialVideosList,
	DatePicker,
} from '@/components/formItem'
import { Heading, ListSelect, useListSelect } from '@/components/general'
import useOptions from '@/components/product/ProductTable/hooks/useOptions'
import {
	keyLabelMapper,
	termToOptions,
} from '@/components/product/ProductTable/utils'
import { TUserRecord } from '@/components/user/types'
import { useEnv } from '@/hooks'
import { useParseData, useRecord } from '@/pages/admin/Courses/Edit/hooks'
import { decodeSlug } from '@/utils'

const { Item } = Form

const CourseDescriptionComponent = ({
	formProps,
}: {
	formProps: FormProps
}) => {
	const form = formProps.form as FormInstance
	const { options } = useOptions({ endpoint: 'courses/options' })
	const { product_cats = [], product_tags = [] } = options
	const { SITE_URL, COURSE_PERMALINK_STRUCTURE } = useEnv()
	const productUrl = `${SITE_URL}/${COURSE_PERMALINK_STRUCTURE}/`
	const [initTeacherIds, setInitTeacherIds] = useState<string[]>([])
	const course = useRecord()
	const parseData = useParseData()

	// 判斷是否為外部課程（hook 必須無條件呼叫）
	const watchIsExternal = Form.useWatch(['is_external'], form)
	const isExternal = course?.type === 'external' || watchIsExternal === true

	// 課程封面圖：使用 WordPress Media Library 選圖器
	const watchImages: TImage[] = (Form.useWatch(['images'], form) || [])?.filter(
		(i: TImage) => !!i
	)

	const { show, modalProps, ...mediaLibraryProps } = useMediaLibraryModal({
		initItems: watchImages,
		onConfirm: (selectedItems) => {
			form.setFieldValue(['images'], selectedItems)
		},
	})

	/** 移除課程封面圖 */
	const handleRemoveImage = (_imageId: string) => () => {
		form.setFieldValue(
			['images'],
			watchImages.filter(({ id: imageId }) => imageId !== _imageId)
		)
	}

	const { listSelectProps } = useListSelect<TUserRecord>({
		resource: 'users',
		searchField: 'search',
		filters: [
			{
				field: 'is_teacher',
				operator: 'eq',
				value: 'yes',
			},
		],
		initKeys: initTeacherIds,
	})

	const { selectedItems: selectedTeachers } = listSelectProps

	useEffect(() => {
		form.setFieldValue(
			['teacher_ids'],
			selectedTeachers.map((item) => item.id)
		)
	}, [selectedTeachers.length])

	useEffect(() => {
		if (course?.id && course?.teacher_ids?.length) {
			setInitTeacherIds(course?.teacher_ids || [])
		} else {
			setInitTeacherIds([])
		}
	}, [course])

	return (
		<Form {...formProps}>
			<div className="mb-12">
				<Heading>{__('Course Publishing', 'power-course')}</Heading>

				{/* 只在顯示時還原中文；沒改過的話，表單值與存檔內容維持原本的編碼（#481） */}
				<Item
					name={['slug']}
					label={__('Sales URL', 'power-course')}
					getValueProps={(value) => ({ value: decodeSlug(value) })}
				>
					<Input
						className="pc-slug-input"
						addonBefore={decodeSlug(productUrl)}
						addonAfter={<CopyText text={`${productUrl}${course?.slug}`} />}
					/>
				</Item>

				<FiSwitch
					formItemProps={{
						name: ['status'],
						label: __('Published', 'power-course'),
						getValueProps: (value) => ({ value: value === 'publish' }),
						normalize: (value) => (value ? 'publish' : 'draft'),
						hidden: true,
					}}
					switchProps={{
						checkedChildren: __('Published', 'power-course'),
						unCheckedChildren: __('Draft', 'power-course'),
					}}
				/>

				<div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
					{/*
					 * Issue #246：catalog_visibility 隱藏／顯示開關。
					 * 與列表頁 ToggleVisibility 共用同一個 catalog_visibility 欄位（'visible' / 'hidden'），
					 * 透過 useForm 的初始值載入後雙向同步。
					 * Switch 為 boolean，需以 getValueProps / normalize 對映字串：
					 *   - checked（開啟）＝ 隱藏（'hidden'）
					 *   - unchecked（關閉）＝ 顯示（'visible'）
					 */}
					<FiSwitch
						formItemProps={{
							name: ['catalog_visibility'],
							label: __(
								'Hide this course in the storefront listing',
								'power-course'
							),
							getValueProps: (value) => ({ value: value === 'hidden' }),
							normalize: (checked) => (checked ? 'hidden' : 'visible'),
							extra: __(
								'When enabled, this course is hidden from the storefront listing but remains accessible via its direct URL. This differs from a draft, which is unpublished and not accessible at all.',
								'power-course'
							),
						}}
					/>
					<div>
						<DatePicker
							formItemProps={{
								name: ['date_created'],
								label: __('Publish Time', 'power-course'),
								className: 'mb-1',
							}}
						/>
						{/* 常駐排序說明：直接顯示，毋須 hover */}
						<p className="text-xs text-gray-500 m-0">
							{__(
								'This time controls the course order in the list',
								'power-course'
							)}
						</p>
					</div>
				</div>
			</div>
			<div className="mb-12">
				<Heading>{__('Course Description', 'power-course')}</Heading>

				<Item name={['id']} hidden normalize={() => undefined} />

				<div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
					<Item name={['name']} label={__('Course Name', 'power-course')}>
						<Input allowClear />
					</Item>
					<Item
						name={['category_ids']}
						label={keyLabelMapper('product_category_id')}
						initialValue={[]}
					>
						<Select
							{...defaultSelectProps}
							options={termToOptions(product_cats)}
							placeholder={__('Multiple selection', 'power-course')}
						/>
					</Item>
					<Item
						name={['tag_ids']}
						label={keyLabelMapper('product_tag_id')}
						initialValue={[]}
					>
						<Select
							{...defaultSelectProps}
							options={termToOptions(product_tags)}
							placeholder={__('Multiple selection', 'power-course')}
						/>
					</Item>
				</div>
				<div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
					<div>
						{/* eslint-disable-next-line jsx-a11y/label-has-associated-control */}
						<label className="text-sm pb-2 inline-block">
							{__('Short Description', 'power-course')}
						</label>
						<div>
							<BlockNoteDrawer
								resource="courses"
								dataProviderName="power-course"
								parseData={parseData}
							/>
						</div>
					</div>
					<div className="col-span-2">
						<EditorDrawer
							resource="courses"
							dataProviderName="power-course"
							initialEditor={course?.editor as 'power-editor' | 'elementor'}
							parseData={parseData}
						/>
					</div>

					<div className="mb-8">
						{/* eslint-disable-next-line jsx-a11y/label-has-associated-control */}
						<label className="text-sm font-normal inline-block pb-2">
							{__('Course Cover Image', 'power-course')}
						</label>
						<Item name={['images']} hidden initialValue={[]} />
						<div className="flex flex-wrap gap-2">
							{watchImages?.map(({ id: _imageId, url }) => (
								<Image
									key={_imageId}
									className="product-image aspect-square rounded-lg object-cover w-24 h-24"
									preview={{
										mask: (
											<div className="flex flex-col items-center justify-center">
												<div>
													<EyeOutlined />
													<CloseOutlined
														className="ml-2"
														onClick={handleRemoveImage(_imageId)}
													/>
												</div>
											</div>
										),
										maskClassName: 'rounded-lg',
									}}
									src={url || defaultImage}
									fallback={defaultImage}
								/>
							))}
							{watchImages?.length < 1 && (
								<div
									className="group aspect-square rounded-lg cursor-pointer bg-gray-100 hover:bg-blue-100 border-dashed border-2 border-gray-200 hover:border-blue-200 transition-all duration-300 flex justify-center items-center w-24 h-24"
									onClick={show}
								>
									<PlusOutlined className="text-gray-500 group-hover:text-blue-500 transition-all duration-300" />
								</div>
							)}
						</div>
						<MediaLibraryModal
							modalProps={modalProps}
							mediaLibraryProps={{
								...mediaLibraryProps,
								limit: 1,
								uploadProps: {
									accept: 'image/*',
								},
							}}
						/>
					</div>
					<div className="mb-8">
						<p className="mb-3">{__('Course Cover Video', 'power-course')}</p>
						<VideoInput name={['feature_video']} />
					</div>
					<div className="mb-8">
						<p className="mb-3">
							{__('Course Free Preview Videos', 'power-course')}
						</p>
						<TrialVideosList />
					</div>
				</div>
			</div>
			{/* 外部課程：顯示外部連結設定欄位 */}
			{isExternal && (
				<div className="mb-12">
					<Heading>{__('External Link Settings', 'power-course')}</Heading>
					<div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
						<Item
							name={['product_url']}
							label={__('External Link URL', 'power-course')}
							rules={[
								{
									required: true,
									message: __('External Link URL is required', 'power-course'),
								},
								{
									type: 'url',
									message: __(
										'Please enter a valid URL (must start with http:// or https://)',
										'power-course'
									),
								},
							]}
						>
							<Input placeholder="https://example.com/course" allowClear />
						</Item>
						<Item
							name={['button_text']}
							label={__('CTA Button Text', 'power-course')}
						>
							<Input
								placeholder={__('Go to Course', 'power-course')}
								allowClear
							/>
						</Item>
					</div>
				</div>
			)}
			<div className="mb-12">
				<Heading>{__('Instructor Information', 'power-course')}</Heading>
				<ListSelect<TUserRecord>
					listSelectProps={listSelectProps}
					rowName="display_name"
					rowUrl="user_avatar_url"
				/>
				<Item name={['teacher_ids']} hidden initialValue={[]} />
			</div>
		</Form>
	)
}

export const CourseDescription = memo(CourseDescriptionComponent)
