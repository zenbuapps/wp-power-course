<?php

declare( strict_types=1 );

namespace J7\PowerCourse\PowerEmail\Resources\Email\Trigger;

/**
 * 手動寄送給特定用戶的排程佇列（Issue #272）
 *
 * Action Scheduler 對單一任務的 args 有寫死的 8000 字元上限（ActionScheduler_DBStore::$max_args_length，
 * 沒有 filter 可調）。以前把整份收件者名單塞進一個任務，約 1,100 人以上就超過上限，
 * 任務建立失敗卻仍回 send_success，一封都沒寄。
 *
 * 這裡把收件者拆成多批，每批一個 At::SEND_USERS_HOOK 任務（hook 名稱、參數結構、group 都不變，
 * 既有的 At::send_users_callback 不需要改），並檢查每個任務都真的建立成功；
 * 任一批失敗就取消已建立的批次並丟例外，不會出現「寄了一半」又回成功的情況。
 */
final class SendUsersQueue {

	/** @var int 每批收件者人數。user_id 以 JSON 編碼約 4–10 字元，300 人約 1,500–3,300 字元，遠低於 8000 */
	public const BATCH_SIZE = 300;

	/**
	 * 建立寄送任務
	 *
	 * @param array<int|string> $email_ids Email 模板 ID
	 * @param array<int|string> $user_ids  收件者 user ID
	 * @param int|null          $timestamp 排程時間（10 位 timestamp）；null = 立即（async）
	 * @return array<int, int> 建立的 action ID（依批次順序）
	 * @throws \InvalidArgumentException 沒有任何合法的 email_ids 或 user_ids 時
	 * @throws \RuntimeException 任一批任務建立失敗時（已建立的批次會被取消）
	 */
	public static function enqueue( array $email_ids, array $user_ids, ?int $timestamp = null ): array {
		$email_ids = self::normalize_ids( $email_ids );
		$user_ids  = self::normalize_ids( $user_ids );

		if ( [] === $email_ids || [] === $user_ids ) {
			throw new \InvalidArgumentException( \__( 'email_ids and user_ids must both contain at least one valid ID', 'power-course' ) );
		}

		$action_ids  = [];
		$queued_args = [];
		foreach ( \array_chunk( $user_ids, self::BATCH_SIZE ) as $batch ) {
			$args = [
				'email_ids' => $email_ids,
				'user_ids'  => $batch,
			];

			try {
				if ( null === $timestamp ) {
					$action_id = \as_enqueue_async_action( At::SEND_USERS_HOOK, $args, At::AS_GROUP );
				} else {
					$action_id = \as_schedule_single_action( $timestamp, At::SEND_USERS_HOOK, $args, At::AS_GROUP );
				}
			} catch ( \Throwable $th ) {
				self::cancel( $queued_args );
				throw new \RuntimeException( self::failed_message( $th->getMessage() ), 0, $th );
			}

			if ( ! \is_numeric( $action_id ) || (int) $action_id <= 0 ) {
				self::cancel( $queued_args );
				throw new \RuntimeException( self::failed_message( '' ) );
			}

			$action_ids[]  = (int) $action_id;
			$queued_args[] = $args;
		}

		return $action_ids;
	}

	/**
	 * ID 清單轉成不重複的正整數陣列（保留順序）
	 *
	 * @param array<int|string> $ids 原始 ID
	 * @return array<int, int>
	 */
	private static function normalize_ids( array $ids ): array {
		$result = [];
		foreach ( $ids as $id ) {
			if ( ! \is_numeric( $id ) ) {
				continue;
			}
			$int_id = (int) $id;
			if ( $int_id > 0 ) {
				$result[ $int_id ] = $int_id;
			}
		}
		return \array_values( $result );
	}

	/**
	 * 取消已建立的任務（任一批失敗時回滾，避免只寄出部分收件者）
	 *
	 * 每批的 user_ids 互不重疊，所以以 hook + args + group 就能精準對到該批任務。
	 *
	 * @param array<int, array{email_ids: array<int, int>, user_ids: array<int, int>}> $queued_args 已建立任務的參數
	 * @return void
	 */
	private static function cancel( array $queued_args ): void {
		foreach ( $queued_args as $args ) {
			try {
				\as_unschedule_action( At::SEND_USERS_HOOK, $args, At::AS_GROUP );
			} catch ( \Throwable $th ) {
				\J7\WpUtils\Classes\WC::logger(
					"取消寄送任務失敗：{$th->getMessage()}",
					'error',
					[],
					'power_email'
				);
			}
		}
	}

	/**
	 * 任務建立失敗的訊息
	 *
	 * @param string $reason Action Scheduler 回報的原因（可為空）
	 * @return string
	 */
	private static function failed_message( string $reason ): string {
		$message = \__( 'Failed to queue the email sending task. No email was sent.', 'power-course' );
		return '' === $reason ? $message : "{$message} ({$reason})";
	}
}
