import { CloseOutlined, SlidersOutlined } from '@ant-design/icons'
import { useWindowSize } from '@uidotdev/usehooks'
import { __ } from '@wordpress/i18n'
import { Drawer } from 'antd'
import { FC, memo, ReactNode, useState } from 'react'

/**
 * 列表頁的篩選條件容器（Issue #497）
 *
 * 寬度 810px 以上直接顯示；以下收進「更多篩選條件」抽屜。
 * 抽屜用 forceRender 讓表單一直掛著，收合時 FilterTags 才讀得到已套用的條件。
 */
const ResponsiveFilterComponent: FC<{ children: ReactNode }> = ({
	children,
}) => {
	const { width } = useWindowSize()
	const [open, setOpen] = useState(false)

	if ((width || 1920) >= 810) return <>{children}</>

	const close = () => setOpen(false)

	return (
		<>
			<button
				type="button"
				className="text-sm mr-4 cursor-pointer"
				style={{ background: 'none', border: 0, padding: 0 }}
				onClick={() => setOpen(true)}
			>
				<SlidersOutlined className="mr-2" />{' '}
				{__('More filter conditions', 'power-course')}
			</button>
			<Drawer
				title={__('Filter conditions', 'power-course')}
				onClose={close}
				open={open}
				zIndex={999999}
				width="90%"
				placement="left"
				extra={<CloseOutlined onClick={close} />}
				forceRender={true}
				closeIcon={null}
			>
				{children}
			</Drawer>
		</>
	)
}

export const ResponsiveFilter = memo(ResponsiveFilterComponent)
