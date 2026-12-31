import { DeleteOutlined } from '@ant-design/icons'
import { SortableTree, TreeData } from '@ant-design/pro-editor'
import {
	useCustomMutation,
	useApiUrl,
	useInvalidate,
	useList,
	HttpError,
	useDeleteMany,
	useParsed,
} from '@refinedev/core'
import { __, sprintf } from '@wordpress/i18n'
import { message, Typography } from 'antd'
import { cn } from 'antd-toolkit'
import { isEqual as _isEqual } from 'lodash-es'
import {
	useCallback,
	useState,
	useEffect,
	memo,
	Dispatch,
	SetStateAction,
} from 'react'

import { ChapterEdit } from '@/components/chapters'
import {
	EditPanelPlaceholder,
	FloatingBatchBar,
	PopconfirmDelete,
} from '@/components/general'
import { useEditPanelScroll } from '@/hooks'
import { TChapterRecord } from '@/pages/admin/Courses/List/types'
import { getErrorNotification } from '@/utils'

import AddChapters from './AddChapters'
import NodeRender from './NodeRender'
import { chapterToTreeNode, treeToParams } from './utils'

const { Text } = Typography

// 定義最大深度
export const MAX_DEPTH = 5

const LoadingChapters = () => (
	<div className="pl-3">
		{new Array(10).fill(0).map((_, index) => (
			<div
				key={index}
				className=" bg-gray-100 h-7 rounded-sm mb-1 animate-pulse"
			/>
		))}
	</div>
)

type TSortableChaptersProps = {
	/** 所在頁籤是否為目前開啟的頁籤，false 時收起浮動批次列 */
	isActive?: boolean
}

const SortableChaptersComponent = ({
	isActive = true,
}: TSortableChaptersProps) => {
	const { id: courseId } = useParsed()
	const {
		data: chaptersData,
		isFetching: isListFetching,
		isLoading: isListLoading,
	} = useList<TChapterRecord, HttpError>({
		resource: 'chapters',
		dataProviderName: 'power-course',
		filters: [
			{
				field: 'meta_key',
				operator: 'eq',
				value: 'parent_course_id',
			},
			{
				field: 'meta_value',
				operator: 'eq',
				value: courseId,
			},
		],
		pagination: {
			current: 1,
			pageSize: -1,
		},
	})

	const chapters = chaptersData?.data || []

	const [treeData, setTreeData] = useState<TreeData<TChapterRecord>>([])
	const [originTree, setOriginTree] = useState<TreeData<TChapterRecord>>([])
	// 【Issue #216 Bug #1a / #1c】SortableTree 的 key 版本號，
	// 每次排序成功 / 失敗後遞增以強制 unmount/remount，
	// 讓 @ant-design/pro-editor 的內部 state 從最新 React state 重新初始化，
	// 避免下次拖曳用 stale 的 from_tree 計算 diff 失效。
	const [treeVersion, setTreeVersion] = useState(0)
	const invalidate = useInvalidate()

	const apiUrl = useApiUrl('power-course')
	const { mutate, isLoading: isSorting } = useCustomMutation()

	// 每次更新 List 狀態，會算出當次的展開節點 id
	const openedNodeIds = getOpenedNodeIds(treeData)

	useEffect(() => {
		if (!isListFetching) {
			const chapterTree = chapters?.map(chapterToTreeNode)

			// 【Issue #216 Q5】編輯子章節儲存後，自動把父章節加入展開列表，
			// 給予使用者「子章節仍在原位」的視覺確認。
			// 若使用者剛剛展開父章節 → collapse → 點到子章節 → 編輯 → 儲存，
			// 此補強會把父章節重新展開，避免子章節「視覺上消失」。
			const extraOpenedIds: string[] = []
			const selectedParentId = selectedChapter?.parent_id
			if (
				selectedParentId &&
				String(selectedParentId) !== String(courseId) &&
				String(selectedParentId) !== '0'
			) {
				extraOpenedIds.push(String(selectedParentId))
			}

			setTreeData(() => {
				// 恢復原本的 collapsed 狀態（含編輯子章節後自動展開的父章節）
				const newChapterTree = restoreOriginCollapsedState(chapterTree, [
					...openedNodeIds,
					...extraOpenedIds,
				])

				return newChapterTree
			})
			setOriginTree(chapterTree)

			// 每次重新排序後，重新取得章節後，重新 set 選擇的章節
			setSelectedChapter(
				flattenChapters(chapters).find((c) => c.id === selectedChapter?.id) ||
					null
			)

			// Issue #426：已刪除的章節不再算進勾選，否則浮動批次列會殘留
			const existingIds = getAllNodeIds(chapterTree)
			setSelectedIds((prev) => prev.filter((id) => existingIds.includes(id)))
		}
	}, [isListFetching])

	const handleSave = (data: TreeData<TChapterRecord>) => {
		// useParsed 的 id 型別為 BaseKey | undefined，treeToParams 需要 string
		if (!courseId) return
		const from_tree = treeToParams(originTree, String(courseId))
		const to_tree = treeToParams(data, String(courseId))
		const isEqual = _isEqual(from_tree, to_tree)
		if (isEqual) return

		// 單筆刪除章節也走排序 API：從樹上消失的節點就是這次刪除的章節
		const toIds = to_tree.map(({ id }) => id)
		const deletedIds = from_tree
			.map(({ id }) => id)
			.filter((id) => !toIds.includes(id))

		// 這個儲存只存新增，不存章節的細部資料
		message.loading({
			content: __('Saving sort order...', 'power-course'),
			key: 'chapter-sorting',
		})

		mutate(
			{
				url: `${apiUrl}/chapters/sort`,
				method: 'post',
				values: {
					from_tree,
					to_tree,
				},
				// 單筆刪除也走這支 API，標題要寫明是哪個操作失敗
				errorNotification: getErrorNotification(
					deletedIds.length
						? __('Failed to delete chapter', 'power-course')
						: __('Failed to save sort order', 'power-course'),
					{ key: 'chapter-sorting', loadingKey: 'chapter-sorting' }
				),
			},
			{
				onSuccess: () => {
					message.success({
						content: deletedIds.length
							? getDeletedMessage(deletedIds)
							: __('Sort order saved successfully', 'power-course'),
						key: 'chapter-sorting',
					})
				},
				onError: () => {
					// 【Issue #216 Q4】排序失敗時把章節順序還原為拖曳前的 originTree，
					// 避免使用者誤以為已成功（錯誤通知由 errorNotification 顯示）
					setTreeData(originTree)
				},
				onSettled: () => {
					invalidate({
						resource: 'chapters',
						dataProviderName: 'power-course',
						invalidates: ['list'],
					})
					// 【Issue #216 Bug #1a / #1c】強制 SortableTree unmount/remount，
					// 讓 @ant-design/pro-editor 的內部 state 從最新 React state 重新初始化。
					// 無論成功或失敗都遞增，避免 library 內部殘留拖曳中的暫態。
					setTreeVersion((v) => v + 1)
				},
			}
		)
	}

	const [selectedChapter, setSelectedChapter] = useState<TChapterRecord | null>(
		null
	)

	// 單欄時點章節要捲到編輯面板，關閉後回到原本的清單位置（#466）
	const { panelRef, scrollToPanel, scrollBackToList } = useEditPanelScroll()

	const handleSelectChapter = useCallback<
		Dispatch<SetStateAction<TChapterRecord | null>>
	>(
		(chapter) => {
			setSelectedChapter(chapter)
			scrollToPanel()
		},
		[scrollToPanel]
	)

	const handleClosePanel = useCallback(() => {
		setSelectedChapter(null)
		scrollBackToList()
	}, [scrollBackToList])

	const [selectedIds, setSelectedIds] = useState<string[]>([]) // 批次刪除選中的 ids

	const { mutate: deleteMany, isLoading: isDeleteManyLoading } = useDeleteMany()

	return (
		<>
			<div className="mb-8 flex flex-col gap-y-1">
				<AddChapters records={chapters} />
				<Text type="secondary" className="text-xs">
					{__(
						'Hold the ⋮⋮ handle and drag to nest it as a sub-chapter',
						'power-course'
					)}
				</Text>
			</div>
			{/*
			  @ant-design/pro-editor 預設拖曳 handle opacity: 0、hover 才顯示，
			  覆寫讓 handle 常駐顯示，提升拖曳功能的可發現性。
			  不用 Tailwind arbitrary class 是因為本專案的 utilities 建在 powerhouse 外掛的
			  admin.min.css（跨外掛掃描），新 class 要等 powerhouse 重建才生效，
			  inline style 可隨 power-course bundle 自帶、無部署耦合。
			*/}
			<style>{`
				.pc-sortable-chapters .ant-editor-sortable-tree-node-handle {
					opacity: 1;
				}
			`}</style>
			<div
				className={cn(
					'pc-sortable-chapters grid grid-cols-1 xl:grid-cols-2 gap-6',
					isSorting || isListFetching ? 'pointer-events-none' : ''
				)}
			>
				{isListLoading && <LoadingChapters />}
				{!isListLoading && (
					<SortableTree
						// 【Issue #216 Bug #1a / #1c】key 變動時 React 強制 remount，
						// 讓 @ant-design/pro-editor 從最新 React state 重新初始化內部 state
						key={treeVersion}
						hideAdd
						hideRemove
						treeData={treeData}
						onTreeDataChange={(data: TreeData<TChapterRecord>) => {
							setTreeData(data)
							handleSave(data)
						}}
						renderContent={(node) => (
							<NodeRender
								node={node}
								selectedChapter={selectedChapter}
								setSelectedChapter={handleSelectChapter}
								selectedIds={selectedIds}
								setSelectedIds={setSelectedIds}
							/>
						)}
						indentationWidth={48}
						sortableRule={({ activeNode, projected }) => {
							const nodeDepth = getMaxDepth([activeNode])
							const maxDepth = projected?.depth + nodeDepth

							// activeNode - 被拖動的節點
							// projected - 拖動後的資訊

							const sortable = maxDepth <= MAX_DEPTH
							if (!sortable)
								message.error(
									__('Exceeded max depth, operation failed', 'power-course')
								)
							return sortable
						}}
					/>
				)}

				{/*
				  Issue #334：以章節 id 當 key，換章節時整個編輯表單重新 mount。
				  不加 key 時元件會沿用，Refine useForm 在 id 改變時 resetFields，
				  hidden 欄位（如 _elementor_edit_mode）殘留空值被送出。
				*/}
				{selectedChapter && (
					<div ref={panelRef}>
						<ChapterEdit
							key={selectedChapter.id}
							record={selectedChapter}
							onClose={handleClosePanel}
						/>
					</div>
				)}
				{!selectedChapter && !isListLoading && (
					<EditPanelPlaceholder
						text={
							chapters.length
								? __(
										'Click a chapter on the left to start editing',
										'power-course'
									)
								: __('Add a chapter first', 'power-course')
						}
					/>
				)}
			</div>

			{/*
			  Issue #426：勾選後才浮出的批次列（同課程列表 #347）。
			  批次列 portal 到 body，而 antd Tabs 切走後不會卸載本元件，
			  所以離開「章節管理」頁籤時要一併收起，勾選狀態仍保留。
			*/}
			<FloatingBatchBar
				selectedCount={isActive ? selectedIds.length : 0}
				onClear={() => setSelectedIds([])}
			>
				<PopconfirmDelete
					type="button"
					popconfirmProps={{
						onConfirm: () =>
							deleteMany(
								{
									resource: 'chapters',
									dataProviderName: 'power-course',
									ids: selectedIds,
									mutationMode: 'optimistic',
									successNotification: (_data, ids) => ({
										message: getDeletedMessage(ids ?? []),
										type: 'success',
									}),
									errorNotification: (error) => ({
										message:
											error?.message ||
											__(
												'Oops, something went wrong, please try again',
												'power-course'
											),
										type: 'error',
									}),
								},
								{
									onSuccess: () => {
										setSelectedIds([])
									},
								}
							),
					}}
					buttonProps={{
						type: 'default',
						icon: <DeleteOutlined />,
						loading: isDeleteManyLoading,
						children: __('Batch delete', 'power-course'),
					}}
				/>
			</FloatingBatchBar>
		</>
	)
}

export const SortableChapters = memo(SortableChaptersComponent)

/**
 * 章節刪除成功的訊息
 * @param ids 已刪除的章節 id
 * @return 訊息文字
 */
function getDeletedMessage(ids: (string | number)[]) {
	return sprintf(
		// translators: %s: 以逗號分隔的章節 ID 列表，例如 "#12, #34"
		__('Chapters %s deleted successfully', 'power-course'),
		ids.map((id) => `#${id}`).join(', ')
	)
}

/**
 * 遞迴攤平章節與所有子章節
 * @param chapters 章節列表
 * @return 含各層子章節的一維陣列
 */
function flattenChapters(chapters: TChapterRecord[]): TChapterRecord[] {
	return chapters.flatMap((chapter) => [
		chapter,
		...flattenChapters(chapter?.chapters ?? []),
	])
}

/**
 * 取得所有展開的 ids
 * 遞迴取得所有 collapsed = false 的 id
 * @param treeData 樹狀結構
 * @return 所有 collapsed = false 的 id
 */
function getOpenedNodeIds(treeData: TreeData<TChapterRecord>) {
	// 遞迴取得所有 collapsed = false 的 id
	const ids = treeData?.reduce((acc, c) => {
		if (!c.collapsed) acc.push(c.id as string)
		if (c?.children?.length) acc.push(...getOpenedNodeIds(c.children))
		return acc
	}, [] as string[])
	return ids
}

/**
 * 遞迴取得所有節點的 id
 * @param treeData 樹狀結構
 * @return 所有節點的 id
 */
function getAllNodeIds(treeData: TreeData<TChapterRecord>): string[] {
	return treeData.flatMap((node) => [
		String(node.id),
		...getAllNodeIds(node.children ?? []),
	])
}

/**
 * 恢復原本的 collapsed 狀態
 * @param treeData      樹狀結構
 * @param openedNodeIds 展開的 ids
 * @return newTreeData 恢復原本的 collapsed 狀態
 */
function restoreOriginCollapsedState(
	treeData: TreeData<TChapterRecord>,
	openedNodeIds: string[]
) {
	// 遞迴恢復原本的 collapsed 狀態
	const newTreeData: TreeData<TChapterRecord> = treeData?.map((item) => {
		const newItem = item
		if (openedNodeIds.includes(item.id as string)) {
			newItem.collapsed = false
		}

		if (item?.children?.length) {
			newItem.children = restoreOriginCollapsedState(
				item.children,
				openedNodeIds
			)
		}
		return item
	})
	return newTreeData
}

/**
 * 取得樹狀結構的最大深度
 * @param treeData 樹狀結構
 * @param depth    當前深度
 * @return 最大深度
 */
function getMaxDepth(treeData: TreeData<TChapterRecord>, depth = 0) {
	// 如果沒有資料，回傳當前深度
	if (!treeData?.length) return depth

	// 遞迴取得所有子節點的深度
	const childrenDepths: number[] = treeData.map((item) => {
		if (item?.children?.length) {
			return getMaxDepth(item.children, depth + 1)
		}
		return depth
	})

	// 回傳最大深度
	return Math.max(...childrenDepths)
}
