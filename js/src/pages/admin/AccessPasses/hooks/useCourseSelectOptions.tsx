import { useSelect } from '@refinedev/antd'
import { __ } from '@wordpress/i18n'
import { Form, SelectProps } from 'antd'
import { defaultSelectProps } from 'antd-toolkit'

import { useCourseLabelRender } from '@/hooks/useCourseLabelRender'
import { TCourseRecord } from '@/pages/admin/Courses/List/types'
import { ellipsisTagRender } from '@/utils'

/**
 * 課程多選 Select 的 Hook（供 specific 範圍使用）
 *
 * 與 `@/hooks/useCourseSelect` 不同：本 hook **不**在內部以 state 控制 value，
 * 而是回傳純 selectProps（options + server 搜尋），交由外層 antd Form.Item 受控，
 * 使表單能正確帶入 initialValues（course_ids）並隨表單提交。
 *
 * 須置於 antd `<Form>` 內使用：讀取表單的 course_ids，補查不在選單內的課程名稱（#488）。
 *
 * @return selectProps 可直接 spread 到 `<Select mode="multiple" {...selectProps} />`
 */
export const useCourseSelectOptions = (): { selectProps: SelectProps } => {
	const form = Form.useFormInstance()
	const courseIds: (string | number)[] =
		Form.useWatch(['course_ids'], form) ?? []

	const { selectProps: refineSelectProps, query } = useSelect<TCourseRecord>({
		resource: 'courses',
		dataProviderName: 'power-course',
		// courses API 的課名欄位是 name（非 Refine useSelect 預設的 title），
		// 未指定 optionLabel 時 label 會落回 optionValue（course id），
		// 導致已選 tag 顯示課程 id 而非課名。
		optionLabel: 'name',
		optionValue: 'id',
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

	const labelRender = useCourseLabelRender({
		courseIds,
		loadedCourses: query?.data?.data,
	})

	const selectProps: SelectProps = {
		...defaultSelectProps,
		placeholder: __('Search course keyword', 'power-course'),
		...refineSelectProps,
		// 限制每個已選 tag 的最大寬度，避免長課程名稱撐爆欄位（放在所有 spread 之後確保不被覆蓋）
		tagRender: ellipsisTagRender,
		labelRender,
	}

	return { selectProps }
}
