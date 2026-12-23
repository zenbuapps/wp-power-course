import { List } from '@refinedev/antd'
import { __ } from '@wordpress/i18n'

import { PageTitle } from '@/components/general'
import { UserTable } from '@/components/user'
import { CsvUploadButton } from '@/components/user/UserTable'

const Students = () => {
	return (
		<List
			title={
				<PageTitle
					title={__('Students', 'power-course')}
					description={__(
						'View students, grant or remove course access, and update expiry dates.',
						'power-course'
					)}
				/>
			}
			// CSV 上傳不依賴勾選，是頁面主動作，放頁首（#347）
			headerButtons={() => <CsvUploadButton />}
		>
			<UserTable canGrantCourseAccess={true} />
		</List>
	)
}

export default Students
