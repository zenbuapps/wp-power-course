import { List } from '@refinedev/antd'
import { __ } from '@wordpress/i18n'
import { Tabs, TabsProps } from 'antd'
import { memo } from 'react'

import { PageTitle } from '@/components/general'

import Cart from './Cart'
import General from './General'

const Shortcodes = () => {
	const items: TabsProps['items'] = [
		{
			key: 'general',
			label: __('General', 'power-course'),
			children: <General />,
		},
		{
			key: 'cart',
			label: __('Sales cards', 'power-course'),
			children: <Cart />,
		},
	]

	return (
		<List
			title={
				<PageTitle
					title={__('Shortcodes', 'power-course')}
					description={__(
						'Copy a shortcode to show courses or sales cards on any page.',
						'power-course'
					)}
				/>
			}
			headerButtons={() => null}
		>
			<Tabs defaultActiveKey="general" items={items} />
		</List>
	)
}

export default memo(Shortcodes)
