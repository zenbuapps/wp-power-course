import { SortableList, SortableListRef } from '@ant-design/pro-editor'
import { RenderItem } from '@ant-design/pro-editor/es/SortableList/type'
import {
	useList,
	useCreate,
	useParsed,
	useOne,
	useCustomMutation,
	useApiUrl,
} from '@refinedev/core'
import { __ } from '@wordpress/i18n'
import { Button, Empty, message } from 'antd'
import { toFormData } from 'antd-toolkit'
import {
	useCallback,
	useRef,
	memo,
	useState,
	Dispatch,
	SetStateAction,
} from 'react'

import { EditPanelPlaceholder } from '@/components/general'
import { TBundleProductRecord } from '@/components/product/ProductTable/types'
import { useEditPanelScroll } from '@/hooks'
import { TCourseRecord } from '@/pages/admin/Courses/List/types'

import { EditBundle } from './Edit'
import ListItem from './ListItem'

export type TRenderItemOptions = Parameters<RenderItem<TBundleProductRecord>>[1]

const LoadingItems = ({ className }: { className?: string }) => (
	<div>
		{new Array(4).fill(null).map((_, index) => (
			<div
				key={index}
				className={`h-[2.5rem] ml-8 mr-4 mb-1 bg-gray-100 rounded-[0.25rem] animate-pulse ${className}`}
			/>
		))}
	</div>
)

const CourseBundlesComponent = () => {
	// 取得課程 record
	const { id: courseId } = useParsed()
	const { data: courseData } = useOne<TCourseRecord>({
		dataProviderName: 'power-course',
		resource: 'courses',
		id: courseId,
		meta: {
			// 為了避免重複 query，所以加入 meta 與列表的 queryKey 一樣
			label: __('Course list', 'power-course'),
			id: courseId,
		},
	})
	const course = courseData?.data

	// 取得銷售方案列表
	const { data, isLoading } = useList<TBundleProductRecord>({
		dataProviderName: 'power-course',
		resource: 'bundle_products',
		filters: [
			{
				field: 'meta_key',
				operator: 'eq',
				value: 'link_course_ids',
			},
			{
				field: 'meta_value',
				operator: 'eq',
				value: courseId,
			},
			{
				field: 'type',
				operator: 'eq',
				value: ['simple', 'power_bundle_product', 'subscription'],
			},
		],
		sorters: [
			{
				field: 'menu_order',
				order: 'asc',
			},
			{
				field: 'date',
				order: 'desc',
			},
		],
		pagination: {
			pageSize: -1,
		},
		queryOptions: {
			enabled: !!courseId,
			staleTime: 0,
			cacheTime: 0,
		},
	})
	const bundleProducts = data?.data || []

	const ref = useRef<SortableListRef>(null)

	// 創建銷售方案
	const { mutate: create, isLoading: isCreating } = useCreate()
	const handleCreate = () => {
		const values = {
			status: 'publish',
			bundle_type: 'bundle',
			name: __('Bundle', 'power-course'),
			link_course_ids: [courseId],
			pbp_product_ids: [courseId], // 預設加入當前課程
			pbp_product_quantities: JSON.stringify({ [String(courseId)]: 1 }), // 數量 1
		}

		const formData = toFormData(values)

		create({
			dataProviderName: 'power-course',
			resource: 'bundle_products',
			values: formData,
			invalidates: ['list'],
		})
	}

	// 選中的商品
	const [selectedProduct, setSelectedProduct] =
		useState<TBundleProductRecord | null>(null)

	// 正在編輯的方案被刪除後不再顯示面板（#495）
	const editingProduct =
		selectedProduct &&
		bundleProducts.some(({ id }) => id === selectedProduct.id)
			? selectedProduct
			: null

	// 單欄時點方案要捲到編輯面板，關閉後回到原本的清單位置（#466）
	const { panelRef, scrollToPanel, scrollBackToList } = useEditPanelScroll()

	const handleSelectProduct = useCallback<
		Dispatch<SetStateAction<TBundleProductRecord | null>>
	>(
		(product) => {
			setSelectedProduct(product)
			scrollToPanel()
		},
		[scrollToPanel]
	)

	const handleClosePanel = useCallback(() => {
		setSelectedProduct(null)
		scrollBackToList()
	}, [scrollBackToList])

	// 批次變更，排序用
	const { mutate: sort } = useCustomMutation()
	const apiUrl = useApiUrl('power-course')

	return (
		<>
			<div className="pc-course-bundles">
				<div className="mb-8">
					<Button type="primary" onClick={handleCreate} loading={isCreating}>
						{__('Add', 'power-course')}
					</Button>
				</div>
				<div className="pc-course-bundles-grid">
					{isLoading && <LoadingItems />}
					{!isLoading && (
						<SortableList<TBundleProductRecord>
							value={bundleProducts}
							ref={ref}
							onChange={(newList) => {
								const sort_list = newList.map(({ id }, index) => ({
									id,
									menu_order: index,
								}))

								sort(
									{
										url: `${apiUrl}/bundle_products/sort`,
										method: 'post',
										values: {
											sort_list,
										},
									},
									{
										onSuccess: () => {
											message.success({
												content: __('Sort order saved', 'power-course'),
												key: 'bundle-sorting',
											})
										},
									}
								)
							}}
							getItemStyles={() => ({
								padding: '0.5rem 1rem',
							})}
							renderEmpty={() => (
								<Empty description={__('No bundles yet', 'power-course')} />
							)}
							renderContent={(item: TBundleProductRecord, index: number) => (
								<ListItem
									record={item}
									index={index}
									setSelectedProduct={handleSelectProduct}
									selectedProduct={selectedProduct}
								/>
							)}
							hideRemove
						/>
					)}
					{editingProduct && course && (
						<div ref={panelRef}>
							{/* Issue #309: 以方案 id 作為 key，切換方案時整個編輯器（含表單與 jotai store）重新 mount */}
							<EditBundle
								key={editingProduct.id}
								record={editingProduct}
								course={course}
								onClose={handleClosePanel}
							/>
						</div>
					)}
					{!editingProduct && !isLoading && (
						<EditPanelPlaceholder
							text={
								bundleProducts.length
									? __(
											'Click a bundle on the left to start editing',
											'power-course'
										)
									: __('Add a bundle first', 'power-course')
							}
						/>
					)}
				</div>
			</div>
		</>
	)
}

export const CourseBundles = memo(CourseBundlesComponent)
