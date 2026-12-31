import { __ } from '@wordpress/i18n'

export const keyLabelMapper = (key: string | number | symbol): string => {
	switch (key) {
		case 'avl_course_ids':
			return __('Granted specific courses', 'power-course')
		case 'search':
			return __('Keyword search', 'power-course')
		case 'include':
			return __('Include specific users', 'power-course')
		default:
			return key as string
	}
}
