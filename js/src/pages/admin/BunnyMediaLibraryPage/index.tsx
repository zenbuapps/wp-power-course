import { List } from '@refinedev/antd'
import { __ } from '@wordpress/i18n'
import { MediaLibrary, TBunnyVideo } from 'antd-toolkit/refine'
import { useState } from 'react'

import { PageTitle } from '@/components/general'

const BunnyMediaLibraryPage = () => {
	const [selectedItems, setSelectedItems] = useState<TBunnyVideo[]>([])
	return (
		<List
			title={
				<PageTitle
					title={__('Bunny media library', 'power-course')}
					description={__(
						'Upload and manage the course videos stored on Bunny.',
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

export default BunnyMediaLibraryPage
