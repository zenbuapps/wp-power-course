import { InboxOutlined } from '@ant-design/icons'
import { __ } from '@wordpress/i18n'
import { Upload as AntdUpload, UploadProps } from 'antd'
import React from 'react'

const { Dragger } = AntdUpload

export const Upload: React.FC<{
	uploadProps: UploadProps
}> = ({ uploadProps }) => {
	return (
		<>
			<div className="aspect-video w-full">
				<Dragger {...uploadProps}>
					<p className="ant-upload-drag-icon">
						<InboxOutlined />
					</p>
					<p className="ant-upload-text">
						{__('Click or drag a file here to upload', 'power-course')}
					</p>
					<p className="ant-upload-hint">
						{__('Only video/mp4 files are supported', 'power-course')}
					</p>
				</Dragger>
			</div>
		</>
	)
}
