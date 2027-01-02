import 'fake-indexeddb/auto'
import {
  activeWorkout, addMeasures, deleteMeasure, deleteSet, deleteWorkout, finishWorkout, localDate, replaceItem, restoreMeasure, restoreSet, saveSet, startWorkout, updateSettings, updateWorkout,
} from '@/data/actions'
import { db } from '@/data/db'
import { slotById } from '@/rules/catalog'
import { buildToday, planItem } from '@/rules/session'
import type { SetRecord } from '@/rules/types'
import { input, kg } from '../rules/helpers'

const today = '2027-01-04'
const local = (day: number, h: number, m: number) => new Date(2027, 0, day, h, m).getTime()
const plan = () => buildToday(input({ today }))
const set = (id: string, at: number, reps = 8): SetRecord => ({ id, warmup: false, weight: kg(50), reps, rir: null, at })

beforeEach(() => Promise.all(db.tables.map((t) => t.clear())))

test('세트는 누른 즉시 남는다', async () => {
  const id = await startWorkout(plan(), 70, local(4, 19, 0))
  await saveSet(id, 'squat', set('a', local(4, 19, 5)))
  db.close()
  await db.open()
  expect((await activeWorkout())!.items[0].sets).toHaveLength(1)
})
test('같은 세트 ID는 하나로 남고 나중 값을 쓴다', async () => {
  const id = await startWorkout(plan(), 70, local(4, 19, 0))
  await Promise.all([saveSet(id, 'squat', set('a', 1, 8)), saveSet(id, 'squat', set('a', 1, 9))])
  expect((await db.workouts.get(id))!.items[0].sets.map((s) => s.reps)).toEqual([9])
})
test('자정을 넘기고 다음 날 끝내도 마지막 세트 날짜로 남는다', async () => {
  const id = await startWorkout(plan(), 70, local(4, 23, 50))
  await updateWorkout(id, (w) => { w.pauses.push({ from: local(4, 23, 55), to: null }) })
  await saveSet(id, 'squat', set('a', local(5, 0, 10)))
  await finishWorkout(id, null)
  const w = (await db.workouts.get(id))!
  expect([w.endedAt, w.localDate, w.pauses[0].to]).toEqual([local(5, 0, 10), '2027-01-05', local(5, 0, 10)])
  expect(w.items.every((i) => i.stop === 'schedule')).toBe(true)
})
test('진행 중이면 새로 시작하지 않는다', async () => {
  const [a, b] = await Promise.all([startWorkout(plan(), 70, 1), startWorkout(plan(), 70, 2)])
  expect(a).toBe(b)
  expect(await db.workouts.count()).toBe(1)
})
test('본세트 없이 끝내면 기록으로 세지 않는다', async () => {
  const id = await startWorkout(plan(), 70, local(4, 19, 0))
  await saveSet(id, 'squat', { ...set('a', local(4, 19, 5)), warmup: true })
  await finishWorkout(id, null)
  const workouts = await db.workouts.toArray()
  expect(workouts[0].deletedAt).not.toBeNull()
  expect(buildToday(input({ today, workouts })).routine).toBe('A')
})
test('고칠 때마다 rev가 오르고 첫 수정 시각은 유지된다', async () => {
  const id = await startWorkout(plan(), 70, 1)
  await db.workouts.update(id, { dirtySince: null })
  const before = (await db.workouts.get(id))!
  await saveSet(id, 'squat', set('a', 1))
  const first = (await db.workouts.get(id))!.dirtySince
  await new Promise((r) => setTimeout(r, 5))
  await saveSet(id, 'squat', set('b', 2))
  const after = (await db.workouts.get(id))!
  expect(first).not.toBeNull()
  expect([after.rev - before.rev, after.dirtySince, after.items[0].plan]).toEqual([2, first, before.items[0].plan])
})
test('대체는 본세트를 적기 전에만 된다', async () => {
  const id = await startWorkout(plan(), 70, 1)
  const next = planItem({ ...input({ today }), slot: slotById('bench'), exerciseId: 'db_bench' })
  await replaceItem(id, next, '')
  expect((await db.workouts.get(id))!.items[1]).toMatchObject({ slotId: 'bench', exerciseId: 'db_bench' })
  await saveSet(id, 'bench', set('a', 1))
  await expect(replaceItem(id, next, '')).rejects.toThrow()
})
test('아파서 쉰 표시는 운동을 마쳐도 남고, 강도와 회복 답변이 저장된다', async () => {
  await updateSettings((s) => { s.painBreakFrom = today })
  const id = await startWorkout(plan(), 70, 1, ['chest'])
  await saveSet(id, 'squat', set('a', 2))
  await finishWorkout(id, 7)
  // 아직 다시 하지 않은 B의 종목에 계속 적용돼야 한다.
  expect((await db.settings.get('app'))!.painBreakFrom).toBe(today)
  expect(await db.workouts.get(id)).toMatchObject({ effort: 7, sore: ['chest'] })
})
test('삭제는 표시만 하고, 없는 기록은 오류를 낸다', async () => {
  const id = await startWorkout(plan(), 70, 1)
  await deleteWorkout(id)
  expect((await db.workouts.get(id))!.deletedAt).not.toBeNull()
  await expect(deleteWorkout('없음')).rejects.toThrow()
  const one = { kg: 70, date: today, at: 1, standard: true, device: '' }
  await addMeasures([{ ...one, kind: 'weight' }, { ...one, kind: 'muscle', kg: 34 }])
  expect((await db.measures.toArray()).map((m) => m.kg).sort()).toEqual([34, 70])
})
test('날짜는 휴대폰의 현지 날짜', () => expect(localDate(local(4, 23, 59))).toBe('2027-01-04'))
test('지운 세트와 몸 기록을 되돌린다', async () => {
  const id = await startWorkout(plan(), 70, local(4, 19, 0))
  for (const s of ['a', 'b', 'c']) await saveSet(id, 'squat', set(s, 1))
  await deleteSet(id, 'squat', 'b')
  await restoreSet(id, 'squat', set('b', 1), 1)
  await restoreSet(id, 'squat', set('b', 1), 1)
  expect((await db.workouts.get(id))!.items[0].sets.map((s) => s.id)).toEqual(['a', 'b', 'c'])

  await addMeasures([{ kind: 'weight', kg: 72, date: today, at: 1, standard: true, device: '' }])
  const [m] = await db.measures.toArray()
  await deleteMeasure(m.id)
  await restoreMeasure(m.id)
  expect(await db.measures.get(m.id)).toMatchObject({ deletedAt: null, rev: 3 })
})
