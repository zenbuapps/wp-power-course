import { List } from '@refinedev/antd'
import { __ } from '@wordpress/i18n'
import { MediaLibrary, TAttachment, TImage } from 'antd-toolkit/wp'
import { useState } from 'react'

import { PageTitle } from '@/components/general'

const MediaLibraryPage = () => {
	const [selectedItems, setSelectedItems] = useState<(TAttachment | TImage)[]>(
		[]
	)
	return (
		<List
			title={
				<PageTitle
					title={__('Media library', 'power-course')}
					description={__(
						'Upload and manage the images and files used on your site.',
						'power-course'
					)}
				/>
			}
			headerButtons={() => null}
		>
			<MediaLibrary
				selectedItems={selectedItems}
				setSelectedItems={setSelectedItems}
				limit={undefined}
			/>
		</List>
	)
}

export default MediaLibraryPage
