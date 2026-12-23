import { UploadOutlined } from '@ant-design/icons'
import { useModal } from '@refinedev/antd'
import { __ } from '@wordpress/i18n'
import { Button, Modal } from 'antd'
import { memo } from 'react'

import CsvUpload from '../CsvUpload'

/**
 * 「CSV 批次上傳學員權限」按鈕＋Modal（#347）
 *
 * CSV 上傳不依賴勾選，屬於頁面的主動作，所以放在學員頁頁首，而不是浮動批次列
 */
const CsvUploadButtonComponent = () => {
	const { show, modalProps } = useModal()

	return (
		<>
			<Button type="primary" icon={<UploadOutlined />} onClick={show}>
				{__('Batch upload student access via CSV', 'power-course')}
			</Button>
			<Modal
				{...modalProps}
				centered
				title={__('Batch upload student access via CSV', 'power-course')}
				footer={null}
				width={800}
			>
				<CsvUpload />
			</Modal>
		</>
	)
}

export const CsvUploadButton = memo(CsvUploadButtonComponent)
