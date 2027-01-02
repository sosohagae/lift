import type { Table } from 'dexie'
import { lastSetAt, type PlannedItem, settingFor, type TodayPlan } from '@/rules/session'
import { workingSets } from '@/rules/progression'
import type { Effort, Measure, Muscle, SetRecord, Synced, Workout, WorkoutItem } from '@/rules/types'
import { type AppSettings, db } from './db'

export function localDate(at: number): string {
  const d = new Date(at)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
}
// randomUUID는 HTTPS나 localhost에서만 있어 같은 와이파이의 휴대폰으로 시험할 때 깨진다.
export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('')

const fresh = (): Omit<Synced, 'id'> => ({ rev: 1, dirtySince: Date.now(), deletedAt: null })

function touch(r: Synced) {
  r.rev += 1
  r.dirtySince ??= Date.now()
}
async function change<T extends Synced>(table: Table<T, string>, id: string, edit: (r: T) => void) {
  await db.transaction('rw', table, async () => {
    const r = await table.get(id)
    if (!r) throw new Error(`기록을 찾을 수 없어요: ${id}`)
    edit(r)
    touch(r)
    await table.put(r)
  })
}

const toItem = (p: PlannedItem, equipment: string): WorkoutItem => ({
  slotId: p.slot.id, exerciseId: p.exerciseId, equipment, plan: p.plan,
  sets: [], stop: null, warmups: p.slot.warmup ? 1 : 0, extraSets: 0,
})
const itemOf = (w: Workout, slotId: string) => {
  const item = w.items.find((i) => i.slotId === slotId)
  if (!item) throw new Error(`종목을 찾을 수 없어요: ${slotId}`)
  return item
}

export const activeWorkout = (): Promise<Workout | undefined> =>
  db.workouts.filter((w) => w.endedAt === null && w.deletedAt === null).first()

export function startWorkout(plan: TodayPlan, bodyKg: number | null, now: number, sore: Muscle[] | null = null): Promise<string> {
  return db.transaction('rw', db.workouts, db.settings, async () => {
    const active = await activeWorkout()
    if (active) return active.id
    const exercises = (await db.settings.get('app'))?.exercises ?? {}
    const id = newId()
    await db.workouts.add({
      ...fresh(), id, routine: plan.routine, startedAt: now, endedAt: null, localDate: localDate(now),
      bodyWeightKg: bodyKg, pauses: [], effort: null, sore,
      items: plan.items.map((p) => toItem(p, settingFor(exercises, p.exerciseId).equipment)),
    })
    return id
  })
}

export const updateWorkout = (id: string, edit: (w: Workout) => void) => change(db.workouts, id, edit)

export const saveSet = (workoutId: string, slotId: string, set: SetRecord) =>
  updateWorkout(workoutId, (w) => {
    const { sets } = itemOf(w, slotId)
    const i = sets.findIndex((s) => s.id === set.id)
    if (i < 0) sets.push(set)
    else sets[i] = set
  })

export const deleteSet = (workoutId: string, slotId: string, setId: string) =>
  updateWorkout(workoutId, (w) => {
    const item = itemOf(w, slotId)
    item.sets = item.sets.filter((s) => s.id !== setId)
  })

export const replaceItem = (workoutId: string, next: PlannedItem, equipment: string) =>
  updateWorkout(workoutId, (w) => {
    const item = itemOf(w, next.slot.id)
    if (workingSets(item).length) throw new Error('이미 기록한 종목은 바꿀 수 없어요')
    w.items[w.items.indexOf(item)] = { ...toItem(next, equipment), sets: item.sets, warmups: item.warmups }
  })

/** 지운 세트를 있던 자리에 되돌린다. */
export const restoreSet = (workoutId: string, slotId: string, set: SetRecord, index: number) =>
  updateWorkout(workoutId, (w) => {
    const { sets } = itemOf(w, slotId)
    if (!sets.some((s) => s.id === set.id)) sets.splice(index, 0, set)
  })

export async function finishWorkout(id: string, effort: Effort | null): Promise<void> {
  await updateWorkout(id, (w) => {
    const end = lastSetAt(w) ?? w.startedAt
    w.endedAt = end
    w.localDate = localDate(end)
    w.effort = effort
    for (const p of w.pauses) p.to ??= end
    for (const i of w.items) if (!i.stop && workingSets(i).length < i.plan.sets) i.stop = 'schedule'
    if (!w.items.some((i) => workingSets(i).length)) w.deletedAt = Date.now()
  })
}

export const deleteWorkout = (id: string) => updateWorkout(id, (w) => { w.deletedAt = Date.now() })

type NewMeasure = Omit<Measure, keyof Synced>
/** 체중과 근육량을 함께 넣으면 둘 다 저장되거나 둘 다 저장되지 않는다. */
export const addMeasures = (list: NewMeasure[]) =>
  db.transaction('rw', db.measures, () => db.measures.bulkAdd(list.map((m) => ({ ...fresh(), ...m, id: newId() }))))
export const editMeasure = (id: string, edit: Pick<Measure, 'kg' | 'date'>) => change(db.measures, id, (m) => { Object.assign(m, edit) })
export const deleteMeasure = (id: string) => change(db.measures, id, (m) => { m.deletedAt = Date.now() })
export const restoreMeasure = (id: string) => change(db.measures, id, (m) => { m.deletedAt = null })

export const emptySettings = (): AppSettings => ({
  id: 'app', rev: 0, dirtySince: null, deletedAt: null, onboardedOn: null, painBreakFrom: null, exercises: {}, setChanges: [],
})
export const updateSettings = (edit: (s: AppSettings) => void): Promise<void> =>
  db.transaction('rw', db.settings, async () => {
    const s = (await db.settings.get('app')) ?? emptySettings()
    edit(s)
    touch(s)
    await db.settings.put(s)
  })

export const setMeta = (key: string, value: unknown) => db.meta.put({ key, value })
