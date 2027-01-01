import 'fake-indexeddb/auto'
import { addMeasures, deleteWorkout, saveSet, updateSettings } from '@/data/actions'
import { db } from '@/data/db'
import { isPending, isStalled, type Remote, type RemoteRow, STALLED_MS, syncNow } from '@/data/sync'
import type { Workout } from '@/rules/types'
import { full } from '../rules/helpers'

const key = (r: Pick<RemoteRow, 'kind' | 'id'>) => `${r.kind}:${r.id}`
function fake(user: string | null = 'u1') {
  const rows = new Map<string, RemoteRow>()
  const remote = {
    rows, pushes: 0,
    userId: async () => user,
    pullAll: async () => structuredClone([...rows.values()]),
    push: async (list: RemoteRow[]) => {
      remote.pushes++
      for (const r of structuredClone(list)) rows.set(key(r), r)
      return list.map(({ kind, id, rev }) => ({ kind, id, rev }))
    },
  } satisfies Remote & { rows: Map<string, RemoteRow>; pushes: number }
  return remote
}
const put = (...list: Workout[]) => db.workouts.bulkPut(list)
const pending = async () => [...(await db.workouts.toArray()), ...(await db.measures.toArray()), ...(await db.settings.toArray())].filter(isPending)
const wipe = () => Promise.all(db.tables.map((t) => t.clear()))
beforeEach(wipe)
beforeAll(() => { vi.spyOn(console, 'warn').mockImplementation(() => {}) })

test('같은 기록을 두 번 보내도 서버에는 하나', async () => {
  const remote = fake()
  const w = full('A', '2027-01-04')
  await put(w)
  expect(await syncNow(remote)).toBe('ok')
  await db.workouts.update(w.id, { dirtySince: 5 })
  await syncNow(remote)
  expect([remote.pushes, remote.rows.size, (await pending()).length]).toEqual([2, 1, 0])
  expect(remote.rows.get(`workouts:${w.id}`)!.data).not.toHaveProperty('dirtySince')
})
test('두 번째 묶음이 실패하면 그만큼만 남고 다음에 보낸다', async () => {
  const remote = fake()
  await put(...Array.from({ length: 51 }, () => full('A', '2027-01-04')))
  const push = remote.push
  let n = 0
  remote.push = async (list) => { if (++n === 2) throw new Error('끊김'); return push(list) }
  expect(await syncNow(remote)).toBe('failed')
  expect(await pending()).toHaveLength(1)
  expect(await syncNow(remote)).toBe('ok')
  expect([await pending(), remote.rows.size]).toEqual([[], 51])
})
test('저장됐지만 답이 끊기면 다시 보내고 하나로 남는다', async () => {
  const remote = fake()
  await put(full('A', '2027-01-04'))
  const push = remote.push
  remote.push = async (list) => { await push(list); throw new Error('답 없음') }
  expect(await syncNow(remote)).toBe('failed')
  expect(await pending()).toHaveLength(1)
  remote.push = push
  await syncNow(remote)
  expect([(await pending()).length, remote.rows.size]).toEqual([0, 1])
})
test('보내는 사이 고치면 고친 값도 이어서 보낸다', async () => {
  const remote = fake()
  const w = full('A', '2027-01-04')
  await put(w)
  const push = remote.push
  const set = { ...w.items[0].sets[0], reps: 99 }
  remote.push = async (list) => {
    const saved = await push(list)
    if (remote.pushes === 1) await saveSet(w.id, 'squat', set)
    return saved
  }
  await syncNow(remote)
  expect(remote.pushes).toBe(2)
  expect((remote.rows.get(`workouts:${w.id}`)!.data as Workout).items[0].sets[0].reps).toBe(99)
  expect(await pending()).toHaveLength(0)
})
async function oldPhone(remote: Remote) {
  await put(full('A', '2027-01-04'), full('B', '2027-01-07'))
  await addMeasures([{ kind: 'weight', kg: 70, date: '2027-01-04', at: 1, standard: true, device: '' }])
  await updateSettings((s) => { s.onboardedOn = '2027-01-04'; s.exercises.bench = { step: null, equipment: '옛 기구', restSec: 200, start: null } })
  await syncNow(remote)
  return { workouts: await db.workouts.toArray(), measures: await db.measures.toArray(), settings: await db.settings.toArray() }
}
test('빈 휴대폰에 모두 돌아온다', async () => {
  const remote = fake()
  const before = await oldPhone(remote)
  await wipe()
  expect(await syncNow(remote)).toBe('ok')
  expect({ workouts: await db.workouts.toArray(), measures: await db.measures.toArray(), settings: await db.settings.toArray() }).toEqual(before)
})
test('복구가 실패하면 아무것도 바꾸거나 보내지 않는다', async () => {
  const remote = fake()
  await put(full('A', '2027-01-04'))
  remote.pullAll = async () => { throw new Error('끊김') }
  expect(await syncNow(remote)).toBe('failed')
  expect([remote.pushes, await db.meta.get('restoredFor'), await db.workouts.count()]).toEqual([0, undefined, 1])
})
test('새 휴대폰에서 먼저 기록하고 로그인해도 옛 기록과 설정을 덮지 않는다', async () => {
  const remote = fake()
  await oldPhone(remote)
  await wipe()
  await updateSettings((s) => { s.onboardedOn = '2027-02-01' })
  const fresh = full('A', '2027-02-01')
  await put(fresh)
  await syncNow(remote)
  expect(await db.workouts.count()).toBe(3)
  expect((await db.settings.get('app'))!.exercises.bench.equipment).toBe('옛 기구')
  expect((remote.rows.get('settings:app')!.data as { onboardedOn: string }).onboardedOn).toBe('2027-01-04')
  expect(remote.rows.has(`workouts:${fresh.id}`)).toBe(true)
})
test('복구하는 사이 계정이 바뀌면 저장하지 않는다', async () => {
  const remote = fake()
  await oldPhone(remote)
  await wipe()
  const users = ['u1', 'u2']
  remote.userId = async () => users.shift()!
  expect([await syncNow(remote), await db.workouts.count(), await db.meta.get('restoredFor')]).toEqual(['failed', 0, undefined])
})
test('지운 기록은 서버에 지움으로 남는다', async () => {
  const remote = fake()
  const w = full('A', '2027-01-04')
  await put(w)
  await syncNow(remote)
  await deleteWorkout(w.id)
  await syncNow(remote)
  expect(remote.rows.get(`workouts:${w.id}`)!.deleted_at).toMatch(/^\d{4}-/)
})
test('로그인하지 않았거나 다른 계정이면 보내지 않는다', async () => {
  await put(full('A', '2027-01-04'))
  const nobody = fake(null)
  expect([await syncNow(nobody), nobody.pushes]).toEqual(['signedOut', 0])
  await syncNow(fake('u1'))
  await put(full('B', '2027-01-07'))
  const other = fake('u2')
  expect([await syncNow(other), other.pushes, await db.workouts.count()]).toEqual(['otherUser', 0, 2])
})
test('서버가 저장하지 않은 기록은 대기로 남고 되풀이하지 않는다', async () => {
  const remote = fake()
  await put(full('A', '2027-01-04'))
  remote.push = async () => { remote.pushes++; return [] }
  expect([await syncNow(remote), remote.pushes, (await pending()).length]).toEqual(['failed', 1, 1])
})
test('동시에 불러도 한 번만 실행하고, 하던 운동은 보내지 않는다', async () => {
  const remote = fake()
  await put(full('A', '2027-01-04'), full('B', '2027-01-05', {}, { endedAt: null }))
  await Promise.all([syncNow(remote), syncNow(remote), syncNow(remote)])
  expect([remote.pushes, remote.rows.size]).toEqual([1, 1])
})
test('3일이 넘어야 멈춘 것으로 본다', () => {
  const w = full('A', '2027-01-04', {}, { dirtySince: 1000 })
  expect([isStalled([w], 1000 + STALLED_MS), isStalled([w], 1001 + STALLED_MS)]).toEqual([false, true])
})
