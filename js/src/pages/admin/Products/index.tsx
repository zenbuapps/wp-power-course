import { List } from '@refinedev/antd'
import { __ } from '@wordpress/i18n'

import { PageTitle } from '@/components/general'

import ProductTable from './ProductTable'

const Products = () => (
	<List
		title={
			<PageTitle
				title={__('Course access binding', 'power-course')}
				description={__(
					'Choose which courses customers can access after buying each product.',
					'power-course'
				)}
			/>
		}
		headerButtons={() => null}
	>
		<ProductTable />
	</List>
)

export default Products
