<?php
/**
 * Elementor meta 防護工具
 *
 * Issue #334：後台章節（或課程）編輯畫面存檔時，表單裡的 hidden 欄位 `_elementor_edit_mode`
 * 在某些情況下是空值（切換章節後 Refine useForm 會 resetFields，而 antd-toolkit DescriptionDrawer
 * 只在 editor 值「改變」時才回填 builder），空字串會經 REST → meta_input 寫回 DB。
 * Elementor 用 `_elementor_edit_mode === 'builder'` 判斷頁面是否由 Elementor 建構，
 * 被清成空字串後前台只輸出 post_content，版面整個跑掉。
 *
 * 原則：Elementor 自己的狀態一律交給 Elementor 管理，Power Course 的 REST 不接受 `_elementor_*` meta。
 */

declare( strict_types=1 );

namespace J7\PowerCourse\Utils;

/** Class ElementorMeta */
abstract class ElementorMeta {

	/** Elementor meta key 前綴 */
	public const PREFIX = '_elementor_';

	/** Elementor 判斷「由 Elementor 建構」的 meta key */
	public const EDIT_MODE_KEY = '_elementor_edit_mode';

	/** Elementor 版面資料 meta key */
	public const DATA_KEY = '_elementor_data';

	/** Elementor 建構模式的值 */
	public const BUILDER = 'builder';

	/**
	 * 從要寫入的 meta 中移除所有 `_elementor_*` key
	 *
	 * 用在 REST 輸入邊界（章節 / 課程更新），避免前端表單殘留的空值蓋掉 Elementor 的狀態。
	 *
	 * @template TValue
	 * @param array<string, TValue> $meta_data 要寫入的 meta
	 * @return array<string, TValue> 移除 `_elementor_*` 後的 meta
	 */
	public static function strip( array $meta_data ): array {
		foreach ( array_keys( $meta_data ) as $key ) {
			if ( str_starts_with( (string) $key, self::PREFIX ) ) {
				unset( $meta_data[ $key ] );
			}
		}
		return $meta_data;
	}

	/**
	 * 判斷單篇文章的 `_elementor_edit_mode` 是否是「被 Power Course 清空」的狀態
	 *
	 * 判定條件（全部成立才算，正常資料一律不動）：
	 * 1. Power Course 的 editor meta 是 elementor
	 * 2. `_elementor_data` 有實際內容（不是空字串、也不是空陣列 `[]`）
	 * 3. `_elementor_edit_mode` 這筆 meta 存在，而且值是空字串
	 *    —— Elementor 自己關閉編輯模式時用的是 delete，不會留空字串，所以空字串就是 #334 的痕跡；
	 *    meta 不存在的情況（使用者在 Elementor 裡主動關閉）不屬於這裡要修的範圍
	 *
	 * @param int $post_id 文章 ID
	 * @return bool
	 */
	public static function is_cleared_edit_mode( int $post_id ): bool {
		if ( 'elementor' !== \get_post_meta( $post_id, 'editor', true ) ) {
			return false;
		}

		$elementor_data = \get_post_meta( $post_id, self::DATA_KEY, true );
		if ( ! is_string( $elementor_data ) || '' === trim( $elementor_data ) || '[]' === trim( $elementor_data ) ) {
			return false;
		}

		if ( ! \metadata_exists( 'post', $post_id, self::EDIT_MODE_KEY ) ) {
			return false;
		}

		return '' === \get_post_meta( $post_id, self::EDIT_MODE_KEY, true );
	}

	/**
	 * 若 `_elementor_edit_mode` 被清空，補回 builder
	 *
	 * @param int $post_id 文章 ID
	 * @return bool 是否有補回
	 */
	public static function restore_cleared_edit_mode( int $post_id ): bool {
		if ( ! self::is_cleared_edit_mode( $post_id ) ) {
			return false;
		}

		// 只更新「值是空字串」的那筆，避免碰到其他值
		return (bool) \update_post_meta( $post_id, self::EDIT_MODE_KEY, self::BUILDER, '' );
	}

	/**
	 * 找出所有被清空的章節 / 課程並補回 builder（版本升級時的一次性修復，可重複執行）
	 *
	 * @param array<string> $post_types 要檢查的 post type
	 * @return array<int> 被修復的文章 ID
	 */
	public static function restore_all_cleared_edit_mode( array $post_types = [ 'pc_chapter', 'product' ] ): array {
		global $wpdb;

		if ( ! $post_types ) {
			return [];
		}

		$placeholders = implode( ',', array_fill( 0, count( $post_types ), '%s' ) );

		// 先用 SQL 粗篩候選（editor = elementor 且 _elementor_edit_mode = ''），再逐筆用 is_cleared_edit_mode 精確判斷
		// phpcs:disable WordPress.DB.PreparedSQLPlaceholders.UnfinishedPrepare, WordPress.DB.PreparedSQL.InterpolatedNotPrepared
		$sql = $wpdb->prepare(
			"SELECT DISTINCT em.post_id
			FROM {$wpdb->postmeta} em
			INNER JOIN {$wpdb->posts} p ON p.ID = em.post_id
			INNER JOIN {$wpdb->postmeta} ed ON ed.post_id = em.post_id AND ed.meta_key = 'editor' AND ed.meta_value = 'elementor'
			WHERE em.meta_key = %s AND em.meta_value = '' AND p.post_type IN ({$placeholders})",
			self::EDIT_MODE_KEY,
			...$post_types
		);
		// phpcs:enable

		/** @var array<string> $candidate_ids */
		$candidate_ids = $wpdb->get_col( $sql ); // phpcs:ignore WordPress.DB.PreparedSQL.NotPrepared, WordPress.DB.DirectDatabaseQuery

		$restored_ids = [];
		foreach ( $candidate_ids as $candidate_id ) {
			$post_id = (int) $candidate_id;
			if ( self::restore_cleared_edit_mode( $post_id ) ) {
				\clean_post_cache( $post_id );
				$restored_ids[] = $post_id;
			}
		}

		return $restored_ids;
	}
}
