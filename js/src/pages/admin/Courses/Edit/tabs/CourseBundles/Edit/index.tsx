import { ExclamationCircleFilled } from '@ant-design/icons'
import { Edit, useForm } from '@refinedev/antd'
import { useLink } from '@refinedev/core'
import { __, sprintf } from '@wordpress/i18n'
import { Form, Switch, Alert, message } from 'antd'
import { toFormData, formatDateRangeData } from 'antd-toolkit'
import { Dayjs } from 'dayjs'
import { Provider, useAtom, useSetAtom, useAtomValue } from 'jotai'
import { useHydrateAtoms } from 'jotai/utils'
import { memo, useEffect, useState } from 'react'

import { EditPanelClose } from '@/components/general'
import { TBundleProductRecord } from '@/components/product/ProductTable/types'
import { TCourseRecord } from '@/pages/admin/Courses/List/types'

import {
	selectedProductsAtom,
	courseAtom,
	bundleProductAtom,
	productQuantitiesAtom,
	isProductsInitializedAtom,
} from './atom'
import BundleForm from './BundleForm'

type TEditBundleProps = {
	record: TBundleProductRecord
	course: TCourseRecord
	/** 關閉編輯面板（單欄時才看得到關閉鈕，#466） */
	onClose: () => void
}

const EditBundleComponent = ({ record, course, onClose }: TEditBundleProps) => {
	// Issue #309: 首次 render 就以當前方案 / 課程初始化 store，避免第一次 render 讀到空值或舊值
	useHydrateAtoms([
		[courseAtom, course],
		[bundleProductAtom, record],
	] as const)

	const Link = useLink()
	const { id, name } = record

	const selectedProducts = useAtomValue(selectedProductsAtom)
	const [theCourse, setTheCourse] = useAtom(courseAtom)
	const setBundleProduct = useSetAtom(bundleProductAtom)
	const quantities = useAtomValue(productQuantitiesAtom)
	const isProductsInitialized = useAtomValue(isProductsInitializedAtom)

	// 初始化資料
	const { formProps, form, saveButtonProps, mutation, onFinish } =
		useForm<TBundleProductRecord>({
			action: 'edit',
			resource: 'bundle_products',
			dataProviderName: 'power-course',
			id,
			redirect: false,
			queryOptions: {
				enabled: false,
			},
			invalidates: ['list'],
			warnWhenUnsavedChanges: true,
		})

	const watchStatus = Form.useWatch(['status'], form)

	// 有沒有還沒儲存的修改，關閉面板前用來決定要不要確認。
	// 商品清單與數量存在 jotai，不會觸發 onValuesChange，另外跟初始化完成時的內容比對
	const [isFormDirty, setIsFormDirty] = useState(false)
	const productsKey = JSON.stringify([
		selectedProducts.map(({ id: productId }) => String(productId)),
		quantities,
	])
	const [savedProductsKey, setSavedProductsKey] = useState<string | null>(null)
	useEffect(() => {
		if (isProductsInitialized) {
			setSavedProductsKey(productsKey)
		}
		// 只在初始化完成時記一次，之後由儲存成功更新
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [isProductsInitialized])
	const isDirty =
		isFormDirty ||
		(savedProductsKey !== null && savedProductsKey !== productsKey)

	useEffect(() => {
		form.setFieldsValue(record)
		setBundleProduct(record)
	}, [record])

	useEffect(() => {
		setTheCourse(course)
	}, [course])

	// 將 [] 轉為 '[]'，例如，清除原本分類時，如果空的，前端會是 undefined，轉成 formData 時會遺失
	const handleOnFinish = () => {
		// Issue #309: 商品清單尚未依當前方案初始化完成時不允許儲存，
		// 否則會把未就緒的 pbp_product_ids / bind_course_ids 寫回方案
		if (!isProductsInitialized) {
			return
		}
		const values = form.getFieldsValue() as Partial<TBundleProductRecord> & {
			bundle_type: 'bundle'
			sale_date_range: [Dayjs | number, Dayjs | number]
			pbp_product_quantities?: Record<string, number>
		}
		if (!selectedProducts?.length && values?.bundle_type === 'bundle') {
			message.error(__('Please select at least one product', 'power-course'))
			return
		}
		form
			.validateFields()
			.then(() => {
				const formattedValues = formatDateRangeData(values, 'sale_date_range', [
					'date_on_sale_from',
					'date_on_sale_to',
				])

				const mutableValues = formattedValues as Record<string, unknown>

				// 確保 quantities 序列化為 JSON 字串（FormData 不支援嵌套物件）
				if (formattedValues.pbp_product_quantities) {
					mutableValues.pbp_product_quantities = JSON.stringify(quantities)
				}

				// Issue #249: pbp_product_ids 與 bind_course_ids 一律以 selectedProducts 為真相來源送出，
				// 並把空陣列顯式轉成 '[]' 字串（比照 Issue #203）——否則 axios toFormData 會略過空陣列，
				// 後端收不到 key 就無法清空 meta / reconcile 綁定，導致「移除課程後又被重置」。
				const productIds = selectedProducts.map(
					({ id: productId }) => productId
				)
				const courseInSelected = selectedProducts.some(
					({ id: productId }) => String(productId) === String(course?.id)
				)
				const bindCourseIds = courseInSelected ? [String(course?.id)] : []

				mutableValues.pbp_product_ids = productIds.length ? productIds : '[]'
				mutableValues.bind_course_ids = bindCourseIds.length
					? bindCourseIds
					: '[]'

				// 儲存後若後端回傳 schedule_notice（設定過去時間立即上/下線），顯示提示
				onFinish(toFormData(formattedValues))
					.then((response) => {
						setSavedProductsKey(productsKey)
						setIsFormDirty(false)
						const scheduleNotice = (
							response as
								| { data?: { schedule_notice?: string | null } }
								| undefined
						)?.data?.schedule_notice
						if (scheduleNotice) {
							message.info(scheduleNotice)
						}
					})
					.catch(() => {
						// 儲存失敗的錯誤已由 Refine 統一處理，這裡不另外提示
					})
			})
			.catch((_error) => {
				message.error(
					__('Please check if any fields are incomplete', 'power-course')
				)
			})
	}

	if (!theCourse) {
		return null
	}

	const editTitle = sprintf(
		/* translators: %s: 銷售方案名稱 */
		__('Edit: %s', 'power-course'),
		name
	)

	return (
		<Edit
			resource="bundle_products"
			dataProviderName="power-course"
			recordItemId={id}
			breadcrumb={null}
			goBack={null}
			headerButtons={() => null}
			title={
				// Issue #413：名稱過長時以省略號截斷，滑過顯示完整名稱；方案 ID 保持可見
				<div className="pl-4 flex items-baseline">
					<span className="truncate" title={editTitle}>
						{editTitle}
					</span>
					<span className="ml-1 shrink-0 text-gray-400 text-xs">#{id}</span>
					<EditPanelClose isDirty={isDirty} onClose={onClose} />
				</div>
			}
			saveButtonProps={{
				...saveButtonProps,
				children: __('Save bundle', 'power-course'),
				icon: null,
				loading: mutation?.isLoading,
				disabled: !isProductsInitialized,
				onClick: handleOnFinish,
			}}
			// 右欄較窄時底列會換成兩行，左側也要留白才不會貼到面板邊緣（Refine 預設只留右側）
			footerButtonProps={{ style: { float: 'right', margin: '0 24px' } }}
			footerButtons={({ defaultButtons }) => (
				<>
					<div className="text-red-500 font-bold mr-8">
						<ExclamationCircleFilled />{' '}
						{__(
							'Bundles are saved separately. Remember to save after editing',
							'power-course'
						)}
					</div>

					<Switch
						className="mr-4"
						checkedChildren={__('Published', 'power-course')}
						unCheckedChildren={__('Draft', 'power-course')}
						value={watchStatus === 'publish'}
						onChange={(checked) => {
							form.setFieldValue(['status'], checked ? 'publish' : 'draft')
							setIsFormDirty(true)
						}}
					/>
					{defaultButtons}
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
				onValuesChange={(changedValues, allValues) => {
					formProps.onValuesChange?.(changedValues, allValues)
					setIsFormDirty(true)
				}}
				layout="vertical"
			>
				<Alert
					className="mb-4"
					message={__('Notes', 'power-course')}
					description={
						<ol className="pl-4">
							<li>
								<b>{__('Bundle deal', 'power-course')}</b>
								{__(
									': You may leave this course unlinked. If this course is not linked, course access will not be granted automatically, and it can be used as an add-on product',
									'power-course'
								)}
							</li>
							<li>
								<b>{__('Subscription', 'power-course')}</b>
								{__(
									': By default, the course access duration will be tied to the subscription product in this bundle. Please make sure the access duration is already saved',
									'power-course'
								)}
							</li>
							<li>
								{__(
									'Bundles are products themselves. You can go to',
									'power-course'
								)}
								<Link to="/products">
									{' '}
									{__('Course Access Binding', 'power-course')}{' '}
								</Link>
								{__(
									'to further adjust course access and viewing duration',
									'power-course'
								)}
							</li>
						</ol>
					}
					type="warning"
					showIcon
					closable
				/>
				<BundleForm />
			</Form>
		</Edit>
	)
}

const EditBundleWithStore = (props: TEditBundleProps) => (
	// Issue #309: 每個方案編輯器各自一個 jotai store（呼叫端以方案 id 作為 key remount），
	// 切換方案或課程時整組狀態隨之丟棄，不會殘留上一筆方案的商品清單與數量
	<Provider>
		<EditBundleComponent {...props} />
	</Provider>
)

export const EditBundle = memo(EditBundleWithStore)
