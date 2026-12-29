import { useList } from '@refinedev/core'
import { SelectProps } from 'antd'
import { useMemo } from 'react'

import { TCourseBaseRecord } from '@/pages/admin/Courses/List/types'

type TCourseId = string | number

type TUseCourseLabelRenderParams = {
	/** 目前已選的課程 ID（數字、字串皆可） */
	courseIds: TCourseId[]
	/** 選單已載入的課程；尚未載入時傳 undefined，等載入後才知道缺哪些 */
	loadedCourses?: Pick<TCourseBaseRecord, 'id' | 'name'>[]
}

/**
 * 讓課程 Select 的已選項目一律顯示課程名稱（Issue #432）
 *
 * 選單只載入前幾門課，已選的課程不在其中時 antd 會直接顯示編號。
 * 這裡把缺少的課程用 `include` 一次補查，只影響顯示，不改動欄位值，也不會塞進下拉選項。
 * 找不到名稱（課程已刪除）時才顯示編號。
 *
 * 不用 Refine `useSelect` 的 `defaultValue`：它走 dataProvider 的 getMany，
 * 沒有帶每頁筆數，後端預設只回 10 筆，選超過 10 門時仍會漏。
 *
 * @return 傳給 antd Select 的 labelRender
 */
export const useCourseLabelRender = ({
	courseIds,
	loadedCourses,
}: TUseCourseLabelRenderParams): NonNullable<SelectProps['labelRender']> => {
	const loadedIds = new Set(loadedCourses?.map(({ id }) => String(id)))
	const missingIds = Array.from(new Set(courseIds.map(String)))
		.filter((id) => id && !loadedIds.has(id))
		.sort()

	const { data } = useList<TCourseBaseRecord>({
		resource: 'courses',
		dataProviderName: 'power-course',
		filters: [
			{ field: 'include', operator: 'eq', value: missingIds },
			// 後端預設不含待審等狀態；any 會涵蓋垃圾桶以外的所有狀態
			{ field: 'status', operator: 'eq', value: 'any' },
		],
		pagination: { pageSize: missingIds.length || 1, mode: 'server' },
		queryOptions: {
			enabled: !!loadedCourses && missingIds.length > 0,
			// 已選課程增減時保留前一次結果，避免名稱閃成編號
			keepPreviousData: true,
		},
	})

	const fetchedCourses = data?.data
	const nameMap = useMemo(
		() =>
			new Map(
				[...(fetchedCourses ?? []), ...(loadedCourses ?? [])].map(
					({ id, name }) => [String(id), name]
				)
			),
		[fetchedCourses, loadedCourses]
	)

	return ({ value, label }) => nameMap.get(String(value)) ?? label ?? value
}
