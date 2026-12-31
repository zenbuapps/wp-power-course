import { useCustom, useApiUrl } from '@refinedev/core'
import { useUserRoles } from 'antd-toolkit/wp'

type TRoleOption = {
	value: string
	label: string
}

type TUsersOptionsResponse = {
	code: string
	message: string
	data: {
		roles: TRoleOption[]
	}
}

/**
 * 取得角色選項
 *
 * 後端回傳的是未翻譯的角色原名；內建角色改用與講師列表「角色」欄相同的名稱（Issue #482），
 * 自訂角色查不到對照時顯示原名。
 */
export const useOptions = () => {
	const apiUrl = useApiUrl()
	const userRoles = useUserRoles()

	const { data, isFetching } = useCustom<TUsersOptionsResponse>({
		url: `${apiUrl}/users/options`,
		method: 'get',
	})

	const roles: TRoleOption[] = (data?.data?.data?.roles ?? []).map(
		({ value, label }) => ({
			value,
			label: userRoles.find((role) => role.value === value)?.label ?? label,
		})
	)

	return {
		roles,
		isFetching,
	}
}
