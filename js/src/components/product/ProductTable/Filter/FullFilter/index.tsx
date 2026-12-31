import { SearchOutlined, UndoOutlined } from '@ant-design/icons'
import { __ } from '@wordpress/i18n'
import {
	FormProps,
	Form,
	Input,
	Select,
	DatePicker,
	Button,
	FormInstance,
	Divider,
	Spin,
} from 'antd'
import { defaultSelectProps, BooleanRadioButton } from 'antd-toolkit'
import { FC, useState, useEffect, memo } from 'react'
import { BsChevronDoubleDown, BsChevronDoubleUp } from 'react-icons/bs'

import useOptions, {
	TUseOptionsParams,
} from '@/components/product/ProductTable/hooks/useOptions'
import { TFilterProps } from '@/components/product/ProductTable/types'
import {
	keyLabelMapper,
	termToOptions,
} from '@/components/product/ProductTable/utils'
import { backordersOptions, stockStatusOptions, statusOptions } from '@/utils'

const { Item } = Form
const { RangePicker } = DatePicker

/** 布林篩選的選項；antd-toolkit 內建的是「ALL／✓／✗」，改用文字（Issue #492） */
const BOOLEAN_OPTIONS = [
	{ label: __('All', 'power-course'), value: '' },
	{ label: __('Yes', 'power-course'), value: '1' },
	{ label: __('No', 'power-course'), value: '0' },
]

export const initialFilteredValues = {
	status: [],
	featured: '',
	downloadable: '',
	virtual: '',
	sold_individually: '',
	is_course: '',
}

/**
 * Filter Component for WooCommerce Product Selector
 * @see https://github.com/woocommerce/woocommerce/wiki/wc_get_products-and-WC_Product_Query
 */

const FullFilter: FC<{
	searchFormProps: FormProps
	optionParams?: TUseOptionsParams
	isCourse?: boolean
}> = ({ searchFormProps, optionParams, isCourse }) => {
	const [isExpand, setIsExpand] = useState(false)
	const form = searchFormProps.form as FormInstance<TFilterProps>
	const handleReset = () => {
		form.resetFields()
		form.submit()
	}

	const { options, isLoading } = useOptions(optionParams)
	const { product_cats = [], product_tags = [], max_price, min_price } = options

	useEffect(() => {
		if (!isLoading) {
			form.setFieldValue(['price_range'], [min_price, max_price])
		}
	}, [isLoading])

	return (
		<Spin spinning={isLoading}>
			<Form<TFilterProps>
				{...searchFormProps}
				layout="vertical"
				initialValues={{
					...initialFilteredValues,
					is_course: '',
				}}
			>
				<div className="grid grid-cols-2 xl:grid-cols-4 gap-x-4">
					<Item name={['s']} label={keyLabelMapper('s')}>
						<Input
							placeholder={__('Fuzzy search', 'power-course')}
							allowClear
						/>
					</Item>

					{/* Issue #364：課程列表永遠只列課程，這格對使用者沒有作用，不顯示；
					    is_course 改由課程列表 useTable 的 permanent filter 固定帶上 */}
					{!isCourse && (
						<BooleanRadioButton
							radioGroupProps={{ options: BOOLEAN_OPTIONS }}
							formItemProps={{
								name: ['is_course'],
								label: keyLabelMapper('is_course'),
							}}
						/>
					)}

					<Item
						name={['product_category_id']}
						label={keyLabelMapper('product_category_id')}
					>
						<Select
							{...defaultSelectProps}
							options={termToOptions(product_cats)}
							placeholder={__('Multiple selection', 'power-course')}
						/>
					</Item>

					<Item
						name={['product_tag_id']}
						label={keyLabelMapper('product_tag_id')}
					>
						<Select
							{...defaultSelectProps}
							options={termToOptions(product_tags)}
							placeholder={__('Multiple selection', 'power-course')}
						/>
					</Item>
					{/* <Item
            name={['price_range']}
            label={keyLabelMapper('price_range')}
            initialValue={[min_price, max_price]}
          >
            <Slider range min={min_price} max={max_price} />
          </Item> */}
				</div>
				<Divider plain className="my-2">
					<Button
						type="link"
						onClick={() => {
							setIsExpand(!isExpand)
						}}
					>
						{isExpand ? (
							<>
								{__('Hide filters', 'power-course')}{' '}
								<BsChevronDoubleUp className="text-xs ml-2" />
							</>
						) : (
							<>
								{__('Show more filters', 'power-course')}{' '}
								<BsChevronDoubleDown className="text-xs ml-2" />
							</>
						)}
					</Button>
				</Divider>
				<div
					className={`grid-cols-2 xl:grid-cols-4 gap-x-4 ${isExpand ? 'grid' : 'tw-hidden'}`}
				>
					{(
						[
							'featured',
							'downloadable',
							'virtual',
							'sold_individually',
						] as (keyof TFilterProps)[]
					).map((key) => (
						<BooleanRadioButton
							key={key}
							radioGroupProps={{ options: BOOLEAN_OPTIONS }}
							formItemProps={{
								name: [key],
								label: keyLabelMapper(key),
							}}
						/>
					))}
					{/* 課程列表的狀態改由表格上方的狀態頁籤切換（#355）；仍保留隱藏欄位，讓頁籤寫入的值會隨表單送出 */}
					{isCourse ? (
						<Item name={['status']} hidden />
					) : (
						<Item name={['status']} label={keyLabelMapper('status')}>
							<Select
								{...defaultSelectProps}
								options={statusOptions}
								placeholder={__('Multiple selection', 'power-course')}
							/>
						</Item>
					)}
					<Item name={['backorders']} label={keyLabelMapper('backorders')}>
						<Select
							{...defaultSelectProps}
							options={backordersOptions}
							placeholder={__('Multiple selection', 'power-course')}
						/>
					</Item>
					<Item name={['stock_status']} label={keyLabelMapper('stock_status')}>
						<Select
							{...defaultSelectProps}
							options={stockStatusOptions}
							placeholder={__('Multiple selection', 'power-course')}
						/>
					</Item>
					<Item name={['date_created']} label={keyLabelMapper('date_created')}>
						<RangePicker className="w-full" />
					</Item>
					<Item name={['sku']} label={keyLabelMapper('sku')}>
						<Input
							placeholder={__('Fuzzy search', 'power-course')}
							allowClear
						/>
					</Item>
				</div>
				<div className="grid grid-cols-2 xl:grid-cols-4 gap-x-4">
					<Button
						htmlType="submit"
						type="primary"
						className="w-full"
						icon={<SearchOutlined />}
					>
						{__('Filter', 'power-course')}
					</Button>
					<Button
						type="default"
						className="w-full"
						onClick={handleReset}
						icon={<UndoOutlined />}
					>
						{__('Reset', 'power-course')}
					</Button>
				</div>
			</Form>
		</Spin>
	)
}

export default memo(FullFilter)
