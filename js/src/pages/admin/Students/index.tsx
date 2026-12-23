import { List } from '@refinedev/antd'
import { __ } from '@wordpress/i18n'

import { PageTitle } from '@/components/general'
import { UserTable } from '@/components/user'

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
			headerButtons={() => null}
		>
			<UserTable canGrantCourseAccess={true} />
		</List>
	)
}

export default Students
