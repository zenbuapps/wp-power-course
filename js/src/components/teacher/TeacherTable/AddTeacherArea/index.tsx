import { PlusOutlined } from '@ant-design/icons'
import { __ } from '@wordpress/i18n'
import { Button, Form, FormInstance } from 'antd'

import { UserDrawer } from '@/components/user'
import { useUserFormDrawer } from '@/hooks'

/** 「建立講師」按鈕與表單抽屜，放在講師列表的頁首右側（Issue #496） */
export const AddTeacherArea = () => {
	const [form] = Form.useForm<FormInstance>()
	const { show, drawerProps } = useUserFormDrawer({
		form,
		resource: 'users',
	})

	return (
		<>
			<Button type="primary" icon={<PlusOutlined />} onClick={show()}>
				{__('Create instructor', 'power-course')}
			</Button>

			<Form layout="vertical" form={form}>
				<UserDrawer {...drawerProps} />
			</Form>
		</>
	)
}
