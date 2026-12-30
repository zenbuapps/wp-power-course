import { PlusOutlined } from '@ant-design/icons'
import { List } from '@refinedev/antd'
import { useCreate } from '@refinedev/core'
import { __ } from '@wordpress/i18n'
import { Button, Tabs } from 'antd'

import { PageTitle } from '@/components/general'
import AsTable from '@/pages/admin/Emails/List/AsTable'
import JsonHealth from '@/pages/admin/Emails/List/JsonHealth'
import Table from '@/pages/admin/Emails/List/Table'

const EmailsList = () => {
	const { mutate: create, isLoading: isCreating } = useCreate({
		resource: 'emails',
		dataProviderName: 'power-email',
		invalidates: ['list'],
		meta: {
			headers: { 'Content-Type': 'multipart/form-data;' },
		},
	})

	return (
		<List
			title={
				<PageTitle
					title={__('Email templates', 'power-course')}
					description={__(
						'Manage the emails sent to students and review scheduled sends.',
						'power-course'
					)}
				/>
			}
			headerButtons={() => (
				<Button
					loading={isCreating}
					type="primary"
					icon={<PlusOutlined />}
					onClick={() => create({ values: {} })}
				>
					{__('Add email', 'power-course')}
				</Button>
			)}
		>
			<Tabs
				items={[
					{
						key: 'emails',
						label: __('Email templates', 'power-course'),
						children: (
							<>
								<JsonHealth />
								<Table />
							</>
						),
					},
					{
						key: 'email-scheduled-actions',
						label: __('Scheduled actions', 'power-course'),
						children: <AsTable />,
					},
				]}
			/>
		</List>
	)
}

export default EmailsList
