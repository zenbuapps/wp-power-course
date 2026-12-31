import { _x } from '@wordpress/i18n'

/**
 * Action Scheduler 排程狀態的顯示文字與 Tag 顏色
 *
 * @param status Action Scheduler 的狀態 slug
 */
export const getASStatus = (status: string) => {
	switch (status) {
		case 'pending':
			return {
				label: _x('Waiting', 'email schedule status', 'power-course'),
				color: 'orange',
			}
		case 'in-progress':
			return {
				label: _x('In progress', 'email schedule status', 'power-course'),
				color: 'blue',
			}
		case 'complete':
			return {
				label: _x('Completed', 'email schedule status', 'power-course'),
				color: 'green',
			}
		case 'failed':
			return {
				label: _x('Failed', 'email schedule status', 'power-course'),
				color: 'red',
			}
		case 'canceled':
			return {
				label: _x('Cancelled', 'email schedule status', 'power-course'),
				color: 'default',
			}
		default:
			return {
				label: status,
				color: 'default',
			}
	}
}
