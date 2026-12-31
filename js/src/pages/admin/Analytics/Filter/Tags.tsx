import { Tag, Form, Typography } from 'antd'
import { uniq } from 'lodash-es'

import { TProductSelectOption } from '@/components/product/ProductTable/types'
import { useRecord } from '@/pages/admin/Courses/Edit/hooks'

const { Text } = Typography

/** 名稱過長時以「…」收尾，不超出卡片；滑過或點選看得到全名（#476） */
const TagName = ({ name }: { name?: string }) => (
	<Text
		ellipsis={{ tooltip: name }}
		style={{ maxWidth: '100%', font: 'inherit', color: 'inherit' }}
	>
		{name}
	</Text>
)

const Tags = ({
	products,
	isLoading,
}: {
	products: TProductSelectOption[]
	isLoading: boolean
}) => {
	const form = Form.useFormInstance()
	const watchProducts = Form.useWatch(['products'], form) || []
	const watchBundleProducts = Form.useWatch(['bundle_products'], form) || []
	const selectedProductIds = uniq([
		...watchProducts,
		...watchBundleProducts,
	])

	const handleClick = (value: string, name: string) => () => {
		const isInclude = selectedProductIds.includes(value)
		const ids: string[] =
			name === 'products' ? watchProducts : watchBundleProducts

		if (isInclude) {
			form.setFieldValue([name], uniq(ids.filter((v) => v !== value)))
		} else {
			form.setFieldValue([name], uniq([...ids, value]))
		}
	}

	const course = useRecord()

	if (isLoading) {
		return new Array(5)
			.fill(0)
			.map((_, index) => (
				<div
					key={index}
					className="w-16 h-6 bg-gray-200 rounded-md animate-pulse mr-2 inline-block"
				/>
			))
	}

	return (
		<div className="mb-4">
			<Tag
				className="cursor-pointer mr-2 max-w-full"
				color={selectedProductIds.includes(course?.id) ? 'blue' : 'default'}
				key={course?.id}
				onClick={handleClick(course?.id as string, 'products')}
				bordered={true}
			>
				<TagName name={course?.name} />
			</Tag>
			{products?.map(({ id, name }) => (
				<Tag
					className="cursor-pointer mr-2 max-w-full"
					color={selectedProductIds.includes(id) ? 'blue' : 'default'}
					key={id}
					onClick={handleClick(id as string, 'bundle_products')}
					bordered={true}
				>
					<TagName name={name} />
				</Tag>
			))}
		</div>
	)
}

export default Tags
