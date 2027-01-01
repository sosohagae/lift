import type { Measure, Synced, Workout } from '@/rules/types'
import { type AppSettings, db } from './db'

export type Kind = 'workouts' | 'measures' | 'settings'
type Stored = Workout | Measure | AppSettings
export type RemoteRow = { kind: Kind; id: string; rev: number; deleted_at: string | null; data: unknown }
export interface Remote {
  /** 로그인한 사용자. 로그인하지 않았으면 null, 서버에 닿지 못하면 오류 */
  userId(): Promise<string | null>
  pullAll(): Promise<RemoteRow[]>
  /** 서버가 저장했다고 돌려준 것만 */
  push(rows: RemoteRow[], userId: string): Promise<Pick<RemoteRow, 'kind' | 'id' | 'rev'>[]>
}
export type SyncState = 'ok' | 'signedOut' | 'otherUser' | 'failed'

const KINDS: Kind[] = ['workouts', 'measures', 'settings']
const BATCH = 50
export const STALLED_MS = 3 * 24 * 60 * 60 * 1000

/** 하고 있는 운동은 끝낸 뒤에 보낸다. */
export const isPending = (r: Synced) => r.dirtySince !== null && !('endedAt' in r && r.endedAt === null && r.deletedAt === null)
export const isStalled = (pending: Synced[], now: number) => pending.some((r) => now - r.dirtySince! > STALLED_MS)

const toRow = (kind: Kind, { dirtySince: _, ...data }: Stored): RemoteRow => ({
  kind, id: data.id, rev: data.rev, data,
  deleted_at: data.deletedAt === null ? null : new Date(data.deletedAt).toISOString(),
})

async function pendingRows(): Promise<RemoteRow[]> {
  const lists = await Promise.all(KINDS.map(async (kind) => (await db.table<Stored>(kind).toArray()).filter(isPending).map((r) => toRow(kind, r))))
  return lists.flat()
}

/** 서버 기록을 모두 받은 다음 한 번에 저장한다. ID가 겹치면 서버 것을 쓰고, 휴대폰에만 있는 기록은 남긴다. */
async function restore(remote: Remote, userId: string) {
  const rows = await remote.pullAll()
  if ((await remote.userId()) !== userId) throw new Error('복구하는 사이 계정이 바뀌었어요')
  await db.transaction('rw', db.workouts, db.measures, db.settings, db.meta, async () => {
    for (const kind of KINDS) {
      await db.table(kind).bulkPut(rows.filter((r) => r.kind === kind).map((r) => ({ ...(r.data as Stored), dirtySince: null })))
    }
    await db.meta.bulkPut([{ key: 'restoredFor', value: userId }, { key: 'lastBackupAt', value: rows.length ? Date.now() : null }])
  })
}

async function pushPending(remote: Remote, userId: string) {
  // 보내는 사이에 고친 기록이 있으면 이어서 보낸다.
  for (let rows = await pendingRows(); rows.length; rows = await pendingRows()) {
    for (let i = 0; i < rows.length; i += BATCH) {
      const batch = rows.slice(i, i + BATCH)
      const saved = await remote.push(batch, userId)
      await db.transaction('rw', db.workouts, db.measures, db.settings, db.meta, async () => {
        for (const { kind, id, rev } of saved) {
          if ((await db.table<Stored>(kind).get(id))?.rev === rev) await db.table(kind).update(id, { dirtySince: null })
        }
        if (saved.length) await db.meta.put({ key: 'lastBackupAt', value: Date.now() })
      })
      if (saved.length < batch.length) throw new Error('서버가 일부 기록을 저장하지 않았어요')
    }
  }
}

let running: Promise<SyncState> | null = null

/** 이 휴대폰에서 처음 로그인하면 복구부터 하고, 그다음 밀린 기록을 보낸다. 복구 전에는 아무것도 보내지 않는다. */
export function syncNow(remote: Remote): Promise<SyncState> {
  running ??= (async (): Promise<SyncState> => {
    try {
      const userId = await remote.userId()
      if (!userId) return 'signedOut'
      const owner = (await db.meta.get('restoredFor'))?.value
      if (owner && owner !== userId) return 'otherUser'
      if (!owner) await restore(remote, userId)
      await pushPending(remote, userId)
      return 'ok'
    } catch (e) {
      console.warn('백업 실패', e)
      return 'failed'
    }
  })().finally(() => { running = null })
  return running
}
