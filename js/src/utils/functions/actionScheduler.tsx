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

/**
 * Action Scheduler 執行紀錄的顯示文字
 *
 * @param event 後端回傳的事件代碼；認不出來的顯示「其他」，原文在展開列
 */
export const getASLogEvent = (event: string) => {
	switch (event) {
		case 'created':
			return _x('Created', 'email schedule log', 'power-course')
		case 'started':
			return _x('Started', 'email schedule log', 'power-course')
		case 'complete':
			return _x('Completed', 'email schedule log', 'power-course')
		case 'failed':
			return _x('Failed', 'email schedule log', 'power-course')
		case 'canceled':
			return _x('Cancelled', 'email schedule log', 'power-course')
		case 'ignored':
			return _x('Skipped', 'email schedule log', 'power-course')
		case 'reset':
			return _x('Reset', 'email schedule log', 'power-course')
		default:
			return _x('Other', 'email schedule log', 'power-course')
	}
}
