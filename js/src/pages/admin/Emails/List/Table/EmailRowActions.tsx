import { CopyOutlined, EditOutlined } from '@ant-design/icons'
import { useNavigation } from '@refinedev/core'
import { __ } from '@wordpress/i18n'
import { memo } from 'react'

import { RowActions, useDuplicate } from '@/components/general'
import { TEmailListRecord } from '@/pages/admin/Emails/types'

/**
 * 信件範本列表操作欄（#455）
 *
 * 外露「編輯」；「⋯」選單內放「複製信件」。
 */
const EmailRowActionsComponent = ({ record }: { record: TEmailListRecord }) => {
	const { edit } = useNavigation()
	const { handleDuplicate, isLoading } = useDuplicate({
		id: record.id,
		invalidateProps: {
			resource: 'emails',
			dataProviderName: 'power-email',
		},
	})

	return (
		<RowActions
			actions={[
				{
					key: 'edit',
					label: __('Edit', 'power-course'),
					icon: <EditOutlined />,
					onClick: () => edit('emails', record.id),
				},
			]}
			menuActions={[
				{
					key: 'duplicate',
					label: __('Duplicate email', 'power-course'),
					icon: <CopyOutlined />,
					disabled: isLoading,
					onClick: handleDuplicate,
				},
			]}
		/>
	)
}

export const EmailRowActions = memo(EmailRowActionsComponent)
