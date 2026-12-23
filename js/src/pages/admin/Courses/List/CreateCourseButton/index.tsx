import { PlusOutlined, DownOutlined } from '@ant-design/icons'
import { useCreate } from '@refinedev/core'
import { __ } from '@wordpress/i18n'
import { Button, Dropdown, MenuProps } from 'antd'
import { memo } from 'react'

/**
 * 「新增課程」下拉按鈕（站內課程／外部平台課程）
 *
 * 放在課程列表頁首右側（#348），原本在表格卡片左上。
 */
const CreateCourseButtonComponent = () => {
	const { mutate: create, isLoading: isCreating } = useCreate({
		resource: 'courses',
		dataProviderName: 'power-course',
		invalidates: ['list'],
		meta: {
			headers: { 'Content-Type': 'multipart/form-data;' },
		},
	})

	/** 建立站內課程 */
	const createInternalCourse = () => {
		create({
			values: {
				name: __('New course', 'power-course'),
				is_external: false,
				// 站內課程預設為虛擬商品（線上課程無需物流）
				virtual: 'yes',
			},
		})
	}

	/** 建立外部平台課程（product_url 先填預設值，待使用者進入編輯頁修改） */
	const createExternalCourse = () => {
		create({
			values: {
				name: __('New external platform course', 'power-course'),
				is_external: true,
				product_url: 'https://example.com',
			},
		})
	}

	/** 新增課程下拉選單（Issue #235：每個選項顯示永久可見的 description 文字） */
	const createMenuItems: MenuProps['items'] = [
		{
			key: 'internal',
			label: (
				<div className="py-1">
					<div>{__('In-site course', 'power-course')}</div>
					<div className="text-xs text-gray-400">
						{__(
							'Courses watched directly on this site, with chapter/video/student management.',
							'power-course'
						)}
					</div>
				</div>
			),
			onClick: createInternalCourse,
		},
		{
			key: 'external',
			label: (
				<div className="py-1">
					<div>{__('External platform course', 'power-course')}</div>
					<div className="text-xs text-gray-400">
						{__(
							'Redirects to courses on other platforms (e.g., Hahow, Udemy); only the sales page is shown on this site.',
							'power-course'
						)}
					</div>
				</div>
			),
			onClick: createExternalCourse,
		},
	]

	return (
		<Dropdown menu={{ items: createMenuItems }} disabled={isCreating}>
			<Button loading={isCreating} type="primary" icon={<PlusOutlined />}>
				{__('Add course', 'power-course')} <DownOutlined />
			</Button>
		</Dropdown>
	)
}

export const CreateCourseButton = memo(CreateCourseButtonComponent)
