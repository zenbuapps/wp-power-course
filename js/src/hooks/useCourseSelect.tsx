import { useSelect } from '@refinedev/antd'
import { __ } from '@wordpress/i18n'
import { SelectProps } from 'antd'
import { defaultSelectProps } from 'antd-toolkit'
import { useState } from 'react'

import { TCourseRecord } from '@/pages/admin/Courses/List/types'
import { ellipsisTagRender } from '@/utils'

import { useCourseLabelRender } from './useCourseLabelRender'

type TUseCourseSelectParams = {
	selectProps?: SelectProps
	/**
	 * 已選的課程 ID，用來補查不在選單內的課程名稱（Issue #432）。
	 * 值由外層 Form 控制時傳入；省略則使用本 hook 內部的 courseIds。
	 */
	selectedIds?: (string | number)[]
}

export const useCourseSelect = (params?: TUseCourseSelectParams) => {
	const selectProps = params?.selectProps
	const [courseIds, setCourseIds] = useState<string[]>([])

	const { selectProps: refineSelectProps, query } = useSelect<TCourseRecord>({
		resource: 'courses',
		dataProviderName: 'power-course',
		debounce: 500,
		pagination: {
			pageSize: 20,
			mode: 'server',
		},
		onSearch: (value) => [
			{
				field: 's',
				operator: 'contains',
				value,
			},
		],
	})

	const courses = query?.data?.data ?? []

	const options = courses?.map((course) => ({
		label: course.name,
		value: course.id,
	}))

	const labelRender = useCourseLabelRender({
		// 呼叫端改成單選時（如講師列表篩選），courseIds 實際上是字串或 undefined
		courseIds: params?.selectedIds ?? [courseIds ?? []].flat(),
		loadedCourses: query?.data?.data,
	})

	const mergedSelectProps: SelectProps = {
		...defaultSelectProps,
		value: courseIds,
		onChange: (value: string[]) => {
			setCourseIds(value)
		},
		placeholder: __('Search course keyword', 'power-course'),
		...selectProps,
		...refineSelectProps,
		options,
		// 限制每個已選 tag 的最大寬度，避免長課程名稱撐爆欄位（放在所有 spread 之後確保不被覆蓋）
		tagRender: ellipsisTagRender,
		labelRender,
	}

	return {
		selectProps: mergedSelectProps,
		courseIds,
		setCourseIds,
	}
}
