import { useParsed } from '@refinedev/core'
import { useWindowSize } from '@uidotdev/usehooks'
import { __, sprintf } from '@wordpress/i18n'
import { Switch, TableProps, Tooltip } from 'antd'
import { useSetAtom } from 'jotai'
import { useState } from 'react'

import { AvlCoursesList } from '@/components/user/AvlCoursesList'
import { TUserRecord } from '@/components/user/types'
import { UserName } from '@/components/user/UserName'

import { studentEditModalAtom } from '../atom'

/**
 * 窄螢幕（< 1100px）的欄位最小寬度（px），讓表頭維持單行、改由表格水平捲動（Issue #433）
 * 1100px 以上空間足夠，維持自動分配
 */
const NARROW_MIN_WIDTH = {
	/** 標題＋「顯示全部」開關 */
	avl_courses: 280,
	billing_phone: 60,
}

type TUseColumnsParams = {
	onClick?: (_record: TUserRecord | undefined) => () => void
	/** 「顯示全部」開關由外部控制時傳入（切換時需要重新查詢的表格用）；不傳則由本 hook 自行記錄 */
	showAllCourses?: boolean
	onShowAllCoursesChange?: (_checked: boolean) => void
}

const useColumns = (params?: TUseColumnsParams) => {
	const { width } = useWindowSize()
	const isNarrow = (width || 400) < 1100
	const getMinWidthCell = (minWidth: number) => () =>
		isNarrow ? { style: { minWidth } } : {}

	const setEditModal = useSetAtom(studentEditModalAtom)
	// 預設點擊行為：開啟學員快速編輯 Modal；若外部傳入 onClick 則優先使用
	const handleClick =
		params?.onClick ??
		((record: TUserRecord | undefined) => () =>
			setEditModal({ user_id: record?.id, open: true }))
	// 通行證、信件編輯頁的網址也有 id，但那不是課程；只有課程頁才比對「目前這堂課」（Issue #472）
	const { resource, id } = useParsed()
	const currentCourseId = 'courses' === resource?.name ? id : undefined

	/**
	 * Issue #226：將「顯示全部」switch 上提到表頭，一次套用全部 row。
	 * 狀態僅本次頁面停留有效（不寫 localStorage），切 tab / reload / 跳堂後自動重置 OFF。
	 *
	 * 渲染規則：
	 * - currentCourseId 存在（Course Edit 頁的學員管理 TAB）→ 表頭渲染 switch；初始 OFF
	 * - currentCourseId 不存在（/admin/students 全局頁）→ 表頭不渲染 switch；
	 *   AvlCoursesList 內部會因 !currentCourseId fallback 永遠展全部，等同既有行為
	 */
	const [innerShowAllCourses, setInnerShowAllCourses] = useState(false)
	const showAllCourses = params?.showAllCourses ?? innerShowAllCourses
	const setShowAllCourses =
		params?.onShowAllCoursesChange ?? setInnerShowAllCourses

	const grantedCoursesTitle = currentCourseId ? (
		<div className="flex items-center justify-between gap-2 whitespace-nowrap">
			<span>{__('Granted courses', 'power-course')}</span>
			<div className="flex items-center gap-2 text-xs font-normal">
				<Tooltip
					title={__('Show all courses granted to the user', 'power-course')}
				>
					<span>{__('Show all', 'power-course')}</span>
				</Tooltip>
				<Switch
					checked={showAllCourses}
					onChange={setShowAllCourses}
					size="small"
				/>
			</div>
		</div>
	) : (
		__('Granted courses', 'power-course')
	)

	const columns: TableProps<TUserRecord>['columns'] = [
		{
			title: __('Student', 'power-course'),
			dataIndex: 'id',
			width: 180,
			render: (_, record) => <UserName record={record} onClick={handleClick} />,
		},
		{
			title: grantedCoursesTitle,
			dataIndex: 'avl_courses',
			// Issue #353：課程資訊改為可換行後，給這欄較大的比例
			width: 400,
			onCell: getMinWidthCell(NARROW_MIN_WIDTH.avl_courses),
			render: (_avl_courses, record) => (
				<AvlCoursesList
					record={record}
					currentCourseId={currentCourseId as string | undefined}
					showAllCourses={showAllCourses}
				/>
			),
		},
		{
			title: __('Phone', 'power-course'),
			dataIndex: 'billing_phone',
			width: 140,
			onCell: getMinWidthCell(NARROW_MIN_WIDTH.billing_phone),
			render: (phone) => phone || '-',
		},
		{
			title: __('Registered at', 'power-course'),
			dataIndex: 'user_registered',
			width: 180,
			render: (user_registered, record) => (
				<>
					{/* 兩行各自不折行，欄寬不夠時由表格橫向捲動（Issue #474） */}
					<p className="m-0 whitespace-nowrap">
						{sprintf(
							// translators: %s: 相對時間，如「3天前」
							__('Registered %s', 'power-course'),
							record?.user_registered_human
						)}
					</p>
					<p className="m-0 text-gray-400 text-xs whitespace-nowrap">
						{user_registered}
					</p>
				</>
			),
		},
	]

	return columns
}

export default useColumns
