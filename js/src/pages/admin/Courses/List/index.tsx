import { List } from '@refinedev/antd'
import { __ } from '@wordpress/i18n'

import { PageTitle } from '@/components/general'
import { CreateCourseButton } from '@/pages/admin/Courses/List/CreateCourseButton'
import Table from '@/pages/admin/Courses/List/Table'

// TODO  有空把 Item.*hidden 簡化一下

const CourseList = () => {
	return (
		<List
			title={
				<PageTitle
					title={__('Course list', 'power-course')}
					description={__(
						'Create and manage courses, their chapters, prices and students.',
						'power-course'
					)}
				/>
			}
			headerButtons={() => <CreateCourseButton />}
		>
			<Table />
		</List>
	)
}

export default CourseList
