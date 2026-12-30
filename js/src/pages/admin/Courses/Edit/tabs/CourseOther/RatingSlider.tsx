import { __ } from '@wordpress/i18n'
import { Slider } from 'antd'

type TRatingSliderProps = {
	id?: string
	value?: number | null
	onChange?: (value: number) => void
}

/**
 * 自訂課程評分滑桿（Issue #452）
 *
 * 沒設定過時表單值維持 null，使用者操作後才寫入。此時把手停在最左邊（保留鍵盤操作），
 * 直接點 0 不會觸發 onChange（數值沒變），所以另外用 onChangeComplete 補寫入 0。
 */
export const RatingSlider = ({ id, value, onChange }: TRatingSliderProps) => {
	const isUnset = value === null || value === undefined

	return (
		<Slider
			id={id}
			step={0.1}
			min={0}
			max={5}
			value={isUnset ? undefined : value}
			onChange={onChange}
			onChangeComplete={isUnset ? onChange : undefined}
			ariaValueTextFormatterForHandle={(val) =>
				isUnset ? __('Not set yet', 'power-course') : String(val)
			}
		/>
	)
}
