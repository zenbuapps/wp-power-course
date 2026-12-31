import { Edit, useForm } from '@refinedev/antd'
import { __ } from '@wordpress/i18n'
import {
	Tabs,
	TabsProps,
	Form,
	Switch,
	Button,
	Tooltip,
	FormProps,
	Space,
} from 'antd'
import { cn, formatDateRangeData } from 'antd-toolkit'
import { TImage } from 'antd-toolkit/wp'
import { memo, useMemo, useState } from 'react'

import { SortableChapters } from '@/components/course'
import { useEnv, useStickyTopStyle } from '@/hooks'
import TypeSwitcher from '@/pages/admin/Courses/Edit/components/TypeSwitcher'
import {
	RecordContext,
	ParseDataContext,
} from '@/pages/admin/Courses/Edit/hooks'
import {
	CourseDescription,
	CourseQA,
	CourseAnnouncement,
	CoursePrice,
	CourseBundles,
	CourseOther,
	CourseStudents,
	CourseAnalysis,
} from '@/pages/admin/Courses/Edit/tabs'
import { TCourseRecord } from '@/pages/admin/Courses/List/types'

const { Item } = Form

/** 外部課程隱藏的 Tab keys */
const EXTERNAL_HIDDEN_TABS = [
	'CourseBundle',
	'Chapters',
	'CourseStudents',
	'CourseAnalysis',
]

/**
 * Issue #203：Courses Edit 頁可清空的選填欄位清單。
 * - 未送 key = 保持原狀（向下相容）
 * - 送 '' = 清空
 *
 * 新增欄位時請同步更新此清單。後端對應實作：
 *   - data 欄位：`handle_save_course_data`
 *   - meta 欄位：`handle_save_course_meta_data`
 */
const CLEARABLE_FIELDS = [
	'sale_price',
	'date_on_sale_from',
	'date_on_sale_to',
	// Issue #250：short_description 已改由 BlockNoteDrawer 專屬 API 管理，不再隨主表單
	// 送出（見 handleOnFinish 的剔除）。清空語義改走 drawer 儲存流程（編輯器清空後儲存
	// 會送 short_description: ''），故從本清單移除。
	'slug',
	'purchase_note',
	'limit_type',
	'limit_value',
	'limit_unit',
	'course_schedule',
	'feature_video',
	'trial_video',
	'button_text',
	'sku',
] as const

/**
 * Issue #10：trial_videos 為陣列型欄位，清空語義為 [] 而非 ''。
 * 額外處理避免 axios 對 undefined/null 省略 key，導致後端無法觸發清空。
 */
const ARRAY_CLEARABLE_FIELDS = ['trial_videos'] as const

export const CoursesEdit = () => {
	const { SITE_URL, COURSE_PERMALINK_STRUCTURE } = useEnv()
	const [activeKey, setActiveKey] = useState('CourseDescription')
	const stickyTopStyle = useStickyTopStyle()

	// 初始化資料
	const {
		formProps: _formProps,
		saveButtonProps,
		query,
		mutation,
		onFinish,
	} = useForm<TCourseRecord>({
		dataProviderName: 'power-course',
		redirect: false,
	})

	const record = useMemo(() => {
		return query?.data?.data
	}, [query])

	// 判斷是否為外部課程
	// 編輯模式：從 record.type 判斷；新增模式：從 form is_external 欄位判斷
	const isExternalFromRecord = record?.type === 'external'
	const watchIsExternal = Form.useWatch(['is_external'], _formProps.form)
	const isExternal =
		isExternalFromRecord ||
		watchIsExternal === true ||
		watchIsExternal === 'true'

	const parseData = (values: Partial<TCourseRecord>) => {
		// antd-toolkit 的 formatDateRangeData 把回傳型別寫死為
		// `{ [x: string]: any; sale_date_range: undefined }`，與 Partial<TCourseRecord>
		// 沒有任何共同屬性，會觸發 TS 的 weak type detection（TS2322）。
		// 實際回傳的就是拆解 sale_date_range 之後的課程欄位，故在此標註正確型別。
		return formatDateRangeData(values, 'sale_date_range', [
			'date_on_sale_from',
			'date_on_sale_to',
		]) as Partial<TCourseRecord>
	}

	/**
	 * 表單提交前轉換資料
	 * 將 images 欄位轉為 image_id / gallery_image_ids，
	 * 並移除不需要的 files、images 欄位。
	 *
	 * Issue #203：對 CLEARABLE_FIELDS 清單內的欄位，若值為 null/undefined/NaN，
	 * normalize 為空字串（''），確保 axios JSON 序列化不會省略該 key，
	 * 後端收到空字串能正確觸發清空語義。
	 */
	const handleOnFinish = (values: Partial<TCourseRecord>) => {
		const formattedValues = parseData(values) as Record<string, unknown>

		// Issue #203: 對可清空欄位 normalize null/undefined/NaN → ''
		const normalized: Record<string, unknown> = { ...formattedValues }
		for (const key of CLEARABLE_FIELDS) {
			if (!(key in normalized)) continue
			const v = normalized[key]
			if (
				v === undefined ||
				v === null ||
				(typeof v === 'number' && Number.isNaN(v))
			) {
				normalized[key] = ''
			}
		}

		// Issue #10: 陣列型可清空欄位 normalize null/undefined → []
		for (const key of ARRAY_CLEARABLE_FIELDS) {
			if (!(key in normalized)) continue
			const v = normalized[key]
			if (v === undefined || v === null) {
				normalized[key] = []
			}
		}

		// Issue #452：沒設定過評分（null）就不送，避免只是存檔卻寫入評分
		if (
			normalized.custom_rating === null ||
			normalized.custom_rating === undefined
		) {
			delete normalized.custom_rating
		}

		const {
			images = [],
			// @ts-ignore -- files 欄位已廢棄，從表單值中移除以免傳送
			files,
			// Issue #250：description / short_description 由 Drawer（DescriptionDrawer /
			// BlockNoteDrawer）專屬 API 更新。主表單若一起送，會用頁面載入時的舊值覆蓋掉
			// Drawer 剛存的內容，故在此剔除、不隨主表單送出。
			// @ts-ignore -- 刻意解構後不使用，僅用於從 rest 排除
			description,
			// @ts-ignore -- 刻意解構後不使用，僅用於從 rest 排除
			short_description,
			...rest
		} = normalized
		const [mainImage, ...galleryImages] = images as TImage[]

		// Issue #319：後端改為「沒帶 teacher_ids = 不變更講師」。multipart 會丟掉空陣列，
		// 所以表單上講師清空時必須明確送 '[]'（後端 General::parse 轉回 []）才會清除。
		// 表單沒有這個欄位時（key 不存在）維持不送，代表不變更。
		if (
			'teacher_ids' in rest &&
			(!Array.isArray(rest.teacher_ids) || !rest.teacher_ids.length)
		) {
			rest.teacher_ids = '[]'
		}

		onFinish({
			...rest,
			image_id: mainImage ? mainImage.id : '0',
			gallery_image_ids: galleryImages?.length
				? galleryImages.map(({ id }: TImage) => id)
				: '[]',
		})
	}

	// 重組 formProps
	const formProps: FormProps = {
		..._formProps,
		layout: 'vertical',
		onFinish: handleOnFinish,
	}

	// 所有 TAB items
	const allItems: TabsProps['items'] = [
		{
			key: 'CourseDescription',
			forceRender: true,
			label: __('Course Description', 'power-course'),
			children: <CourseDescription formProps={formProps} />,
		},
		{
			key: 'CoursePrice',
			forceRender: true,
			label: __('Course Pricing', 'power-course'),
			children: <CoursePrice formProps={formProps} />,
		},
		{
			key: 'CourseBundle',
			forceRender: false,
			label: __('Bundles', 'power-course'),
			children: <CourseBundles />,
		},
		{
			key: 'Chapters',
			forceRender: false,
			// 這個 Tab 原本的中文標籤是「章節管理」，2026-04 的 i18n 英文化（commit 2c0bb979）
			// 誤併到泛用 msgid 'Chapters'（譯文「章節」），使標籤退化。
			// 'Chapters' 在其他地方仍是「章節」，故此處改用專屬 msgid 還原原始標籤。
			label: __('Chapter management', 'power-course'),
			children: <SortableChapters isActive={activeKey === 'Chapters'} />,
		},
		{
			key: 'CourseQA',
			forceRender: true,
			label: __('Q&A Settings', 'power-course'),
			children: <CourseQA formProps={formProps} />,
		},

		{
			key: 'CourseAnnouncement',
			forceRender: false,
			label: __('Announcements', 'power-course'),
			children: <CourseAnnouncement />,
		},
		{
			key: 'CourseOther',
			forceRender: true,
			label: __('Other Settings', 'power-course'),
			children: <CourseOther formProps={formProps} />,
		},
		{
			key: 'CourseStudents',
			forceRender: false,
			label: __('Students', 'power-course'),
			children: <CourseStudents />,
		},
		{
			key: 'CourseAnalysis',
			forceRender: false,
			label: __('Analytics', 'power-course'),
			children: <CourseAnalysis />,
		},
	]

	// 外部課程隱藏不適用的 Tab
	const items = isExternal
		? allItems.filter(
				(item) => !EXTERNAL_HIDDEN_TABS.includes(item?.key as string)
			)
		: allItems

	const disableSaveButton =
		[
			'CourseBundle',
			'Chapters',
			'CourseStudents',
			'CourseAnalysis',
		].includes(activeKey) && !isExternal

	return (
		<div
			className={cn('sticky-card-actions sticky-tabs-nav', {
				'pc-course-edit--no-footer': disableSaveButton,
			})}
			style={stickyTopStyle}
		>
			<ParseDataContext.Provider value={parseData}>
				<RecordContext.Provider value={record}>
					<Edit
						resource="courses"
						dataProviderName="power-course"
						title={
							<div className="pc-course-edit-title">
								<span
									className="pc-course-edit-title__name"
									title={record?.name}
								>
									{record?.name}
								</span>
								<span className="ml-1 text-gray-400 text-xs">
									#{record?.id}
								</span>
								{record?.id && (
									<TypeSwitcher
										courseId={record.id}
										recordType={
											(record.type as 'simple' | 'external') === 'external'
												? 'external'
												: 'simple'
										}
										studentCount={record.student_count ?? 0}
										chapterCount={record.chapter_count ?? 0}
										bundleCount={(record.bundle_ids ?? []).length}
										onSuccess={() => query?.refetch()}
									/>
								)}
							</div>
						}
						// Issue #404：頁首維持一行，樣式見 styles/course-edit-header.css
						headerProps={{ className: 'pc-course-edit-header' }}
						// Issue #357：外部連結按鈕放頁首右側，頁籤列只放頁籤，避免頁籤被收進「⋯」
						headerButtons={() => (
							<Space wrap>
								<Button
									type="default"
									href={record?.edit_url}
									target="_blank"
									rel="noreferrer"
								>
									{__('Open Classic Product Editor', 'power-course')}
								</Button>
								{!isExternal && (
									<Tooltip
										title={
											record?.classroom_link
												? undefined
												: __(
														'This course has no chapters yet, the classroom is unavailable.',
														'power-course'
													)
										}
									>
										<Button
											href={record?.classroom_link}
											target="_blank"
											rel="noreferrer"
											type="default"
											disabled={!record?.classroom_link}
										>
											{__('Open Classroom', 'power-course')}
										</Button>
									</Tooltip>
								)}

								<Button
									href={`${SITE_URL}/${COURSE_PERMALINK_STRUCTURE}/${record?.slug}`}
									target="_blank"
									rel="noreferrer"
									type="default"
								>
									{__('View Sales Page', 'power-course')}
								</Button>
							</Space>
						)}
						saveButtonProps={{
							...saveButtonProps,
							children: __('Save', 'power-course'),
							icon: null,
							loading: mutation?.isLoading,
						}}
						footerButtons={({ defaultButtons }) =>
							disableSaveButton ? null : (
								<>
									<Form {...formProps}>
										<Item
											noStyle
											name={['status']}
											getValueProps={(value) => {
												return {
													value: value === 'publish',
												}
											}}
											normalize={(value) => {
												return value ? 'publish' : 'draft'
											}}
										>
											<Switch
												className="mr-4"
												checkedChildren={__('Published', 'power-course')}
												unCheckedChildren={__('Draft', 'power-course')}
												disabled={disableSaveButton}
											/>
										</Item>
									</Form>
									{defaultButtons}
								</>
							)
						}
						// Issue #478：沒有按鈕的頁籤連底部列一起拿掉，否則會留一條空白列蓋住清單
						contentProps={disableSaveButton ? { actions: [] } : undefined}
						isLoading={query?.isLoading}
					>
						<Tabs
							activeKey={activeKey}
							onChange={(key) => setActiveKey(key)}
							items={items}
						/>
					</Edit>
				</RecordContext.Provider>
			</ParseDataContext.Provider>
		</div>
	)
}

export default memo(CoursesEdit)
