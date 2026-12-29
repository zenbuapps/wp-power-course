import { useTable } from '@refinedev/antd'
import { HttpError } from '@refinedev/core'
import { __, _n, sprintf } from '@wordpress/i18n'
import {
	Button,
	Table,
	FormInstance,
	Modal,
	Spin,
	TableProps,
	Card,
	Form,
	Typography,
} from 'antd'
import { useRowSelection } from 'antd-toolkit'
import { FilterTags } from 'antd-toolkit/refine'
import { useSetAtom } from 'jotai'
import { useEffect, memo, useState } from 'react'

import { WatchLimit } from '@/components/formItem'
import { FloatingBatchBar } from '@/components/general'
import {
	BindCourses,
	UpdateBoundCourses,
	UnbindCourses,
} from '@/components/product'
import Filter, {
	initialFilteredValues,
} from '@/components/product/ProductTable/Filter'
import {
	TFilterProps,
	TProductRecord,
	TProductVariation,
	TBindCoursesData,
} from '@/components/product/ProductTable/types'
import {
	onSearch,
	keyLabelMapper,
	getDefaultPaginationProps,
	defaultTableProps,
} from '@/components/product/ProductTable/utils'
import { useGCDItems } from '@/hooks'
import { productsAtom } from '@/pages/admin/Products/ProductTable'
import useColumns from '@/pages/admin/Products/ProductTable/hooks/useColumns'
import useValueLabelMapper from '@/pages/admin/Products/ProductTable/hooks/useValueLabelMapper'
import { getInitialFilters } from '@/utils'

const Main = () => {
	const [form] = Form.useForm()
	const watchLimitType = Form.useWatch(['limit_type'], form)

	const { tableProps, searchFormProps } = useTable<
		TProductRecord,
		HttpError,
		TFilterProps
	>({
		resource: 'products',
		dataProviderName: 'power-course',
		onSearch,
		filters: {
			initial: getInitialFilters(initialFilteredValues),
		},
	})

	const { valueLabelMapper } = useValueLabelMapper()

	const { rowSelection, selectedRowKeys, setSelectedRowKeys } =
		useRowSelection<TProductRecord>({
			getCheckboxProps: (record) => {
				// 可變商品的母體不必可選，變體可選就好
				const isVariableProduct = record?.type?.startsWith('variable')
				return {
					disabled: !!isVariableProduct,
					className: isVariableProduct ? 'tw-hidden' : '',
				}
			},
		})

	// 批次列開啟的 Modal（#442）
	const [batchAction, setBatchAction] = useState<'bind' | 'expire' | 'unbind'>(
		'bind'
	)
	const [isModalOpen, setIsModalOpen] = useState(false)
	const openBatchModal = (action: typeof batchAction) => () => {
		setBatchAction(action)
		setIsModalOpen(true)
	}

	/** 觀看時長選「跟隨訂閱」時只套用到訂閱商品，其他勾選的商品不送出 */
	const subscriptionProductIds = (tableProps?.dataSource ?? []).flatMap(
		(product) => {
			if ('subscription' === product.type) return [product.id]
			if ('variable-subscription' === product.type) {
				return product?.children?.map((variation) => variation.id) ?? []
			}
			return []
		}
	)
	const limitProductIds = (selectedRowKeys as string[]).filter(
		(id) =>
			'follow_subscription' !== watchLimitType ||
			subscriptionProductIds.includes(id)
	)

	/*
	 * 換頁時，將已加入的商品全局狀態同步到當前頁面的 selectedRowKeys 狀態
	 * 這樣在換頁時，已加入的商品就會被選中
	 */

	const setCourses = useSetAtom(productsAtom)

	useEffect(() => {
		setCourses([...(tableProps?.dataSource || [])])
	}, [tableProps?.dataSource])

	const columns = useColumns()

	const productAllBindCoursesData = selectedRowKeys.map((key) => {
		return tableProps?.dataSource?.find((product) => product.id === key)
			?.bind_courses_data
	})

	const variationAllBindCoursesData = selectedRowKeys.map((key) => {
		const allVariations = tableProps?.dataSource?.reduce((acc, product) => {
			if (product.children) {
				acc.push(...(product.children as TProductVariation[]))
			}
			return acc
		}, [] as TProductVariation[])
		return allVariations?.find((product) => product.id === key)
			?.bind_courses_data
	})

	const selectedAllBindCoursesData = [
		...productAllBindCoursesData,
		...variationAllBindCoursesData,
	].filter((item) => item !== undefined)

	// 取得最大公約數的課程
	const { GcdItemsTags, selectedGCDs, setSelectedGCDs, gcdItems } =
		useGCDItems<TBindCoursesData>({
			allItems: selectedAllBindCoursesData,
		})

	const closeBatchModal = () => {
		setIsModalOpen(false)
		setSelectedGCDs([])
	}

	const modalTitles = {
		bind: __('Bind other courses', 'power-course'),
		expire: __('Modify expire date', 'power-course'),
		unbind: __('Unbind', 'power-course'),
	}
	// 解除綁定沒有觀看時長，套用到所有勾選的商品
	const modalProductIds =
		'unbind' === batchAction ? (selectedRowKeys as string[]) : limitProductIds

	return (
		<Spin spinning={tableProps?.loading as boolean}>
			<Card title={__('Filter', 'power-course')} className="mb-4">
				<Filter
					searchFormProps={searchFormProps}
					optionParams={{
						endpoint: 'products/options',
					}}
				/>
				<div className="mt-2">
					<FilterTags
						form={searchFormProps?.form as FormInstance<TFilterProps>}
						keyLabelMapper={keyLabelMapper}
						valueLabelMapper={valueLabelMapper}
						booleanKeys={[
							'featured',
							'downloadable',
							'virtual',
							'sold_individually',
							'is_course',
						]}
					/>
				</div>
			</Card>
			<Card>
				<Table
					{...(defaultTableProps as unknown as TableProps<TProductRecord>)}
					{...tableProps}
					pagination={{
						...tableProps.pagination,
						...getDefaultPaginationProps({
							label: __('Products', 'power-course'),
						}),
					}}
					rowSelection={rowSelection}
					columns={columns}
					// Issue #354：比照課程列表設定 scroll.x，欄位不被壓扁，改為橫捲
					scroll={{ x: 1650 }}
				/>
			</Card>

			{/* 勾選後才浮出的批次列，比照學員列表（#347、#442） */}
			<FloatingBatchBar
				selectedCount={selectedRowKeys.length}
				onClear={() => setSelectedRowKeys([])}
			>
				<Button type="primary" onClick={openBatchModal('bind')}>
					{__('Bind other courses', 'power-course')}
				</Button>
				<Button onClick={openBatchModal('expire')}>
					{__('Modify expire date', 'power-course')}
				</Button>
				<Button danger onClick={openBatchModal('unbind')}>
					{__('Unbind', 'power-course')}
				</Button>
			</FloatingBatchBar>

			<Modal
				open={isModalOpen}
				onCancel={closeBatchModal}
				centered
				title={modalTitles[batchAction]}
				footer={null}
				destroyOnClose
			>
				{/* preserve={false}：關閉後觀看時長回到預設值，下次開啟不會沿用上一次的選擇 */}
				<Form layout="vertical" form={form} preserve={false}>
					<Typography.Paragraph type="secondary">
						{sprintf(
							// translators: %d: 已勾選的筆數
							_n(
								'%d selected',
								'%d selected',
								modalProductIds.length,
								'power-course'
							),
							modalProductIds.length
						)}
					</Typography.Paragraph>
					{'unbind' !== batchAction && (
						// 「指定時間」的日期欄沒有下邊距，補上才不會貼著下一個欄位
						<div
							style={{ marginBottom: 'assigned' === watchLimitType ? 24 : 0 }}
						>
							<WatchLimit />
						</div>
					)}
					{'bind' === batchAction && (
						<Form.Item label={__('Select courses', 'power-course')}>
							<BindCourses
								product_ids={modalProductIds}
								onSuccess={closeBatchModal}
							/>
						</Form.Item>
					)}
					{'bind' !== batchAction && (
						<>
							<Form.Item label={__('Select courses', 'power-course')}>
								{gcdItems.length ? (
									<div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
										<GcdItemsTags />
									</div>
								) : (
									<Typography.Text type="secondary">
										{__(
											'The selected products have no bound courses in common',
											'power-course'
										)}
									</Typography.Text>
								)}
							</Form.Item>
							{'expire' === batchAction ? (
								<UpdateBoundCourses
									product_ids={modalProductIds}
									course_ids={selectedGCDs}
									onSettled={closeBatchModal}
								/>
							) : (
								<UnbindCourses
									product_ids={modalProductIds}
									course_ids={selectedGCDs}
									onSettled={closeBatchModal}
								/>
							)}
						</>
					)}
				</Form>
			</Modal>
		</Spin>
	)
}

export default memo(Main)
