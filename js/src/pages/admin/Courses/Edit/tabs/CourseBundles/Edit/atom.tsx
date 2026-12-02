import { atom } from 'jotai'

import { TBundleProductRecord } from '@/components/product/ProductTable/types'
import { TCourseRecord } from '@/pages/admin/Courses/List/types'

export const selectedProductsAtom = atom<TBundleProductRecord[]>([])

export const courseAtom = atom<TCourseRecord | undefined>(undefined)

export const bundleProductAtom = atom<TBundleProductRecord | undefined>(
	undefined
)

// 各商品數量 {"product_id": qty}
export const productQuantitiesAtom = atom<Record<string, number>>({})

/**
 * 商品清單是否已依「當前方案」初始化完成
 * Issue #309: 未完成前商品區顯示載入中、儲存按鈕鎖定，避免把未就緒 / 殘留的清單寫回方案
 */
export const isProductsInitializedAtom = atom<boolean>(false)

/*
 * 注意（Issue #309）：以上 atom 必須在 EditBundle 內的 jotai <Provider> 作用域使用，
 * 每個方案各自一個 store，切換方案 / 課程時整組丟棄，不可改回全域預設 store。
 */
