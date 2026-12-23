import { List } from '@refinedev/antd'
import { __ } from '@wordpress/i18n'

import { PageTitle } from '@/components/general'
import { TeacherTable } from '@/components/teacher'

const Teachers = () => {
	return (
		<List
			title={
				<PageTitle
					title={__('Instructors', 'power-course')}
					description={__(
						'Manage which users are instructors and the courses they teach.',
						'power-course'
					)}
				/>
			}
			headerButtons={() => null}
		>
			<TeacherTable />
		</List>
	)
}

export default Teachers
