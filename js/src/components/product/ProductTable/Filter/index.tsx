import { FormProps } from 'antd'
import { FC, memo } from 'react'

import { ResponsiveFilter } from '@/components/general'
import { TUseOptionsParams } from '@/components/product/ProductTable/hooks/useOptions'

import FullFilter from './FullFilter'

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

const Filter: FC<{
	searchFormProps: FormProps
	optionParams?: TUseOptionsParams
	isCourse?: boolean
}> = ({ searchFormProps, optionParams, isCourse = false }) => {
	return (
		<ResponsiveFilter>
			<FullFilter
				searchFormProps={searchFormProps}
				optionParams={optionParams}
				isCourse={isCourse}
			/>
		</ResponsiveFilter>
	)
}

export default memo(Filter)
