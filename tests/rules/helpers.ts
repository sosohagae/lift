import { ROUTINES, slotById } from '@/rules/catalog'
import type { Entry } from '@/rules/progression'
import { historyFor } from '@/rules/progression'
import { type PlanInput, settingFor } from '@/rules/session'
import type { ItemPlan, Measure, Rir, RoutineId, StopReason, Weight, Workout, WorkoutItem } from '@/rules/types'

export const kg = (value: number): Weight => ({ value, unit: 'kg' })
export const lb = (value: number): Weight => ({ value, unit: 'lb' })
export const at = (date: string, time = '19:00') => Date.parse(`${date}T${time}:00+09:00`)
const synced = { rev: 1, dirtySince: 1, deletedAt: null }
let seq = 0

export type ItemSpec = {
  reps?: number[]; weight?: Weight | null; weights?: Weight[]; rir?: Rir | null
  stop?: StopReason | null; plan?: Partial<ItemPlan>; equipment?: string; as?: string
}
export function item(slotId: string, date: string, s: ItemSpec = {}): WorkoutItem {
  const slot = slotById(slotId)
  const plan: ItemPlan = {
    weight: null, baseSets: slot.sets, sets: slot.sets, repMin: slot.repMin, repMax: slot.repMax, mode: 'normal', ...s.plan,
  }
  const reps = s.reps ?? Array(plan.sets).fill(plan.repMin)
  return {
    slotId, exerciseId: s.as ?? slot.exerciseId, equipment: s.equipment ?? '', plan, stop: s.stop ?? null, warmups: 0, extraSets: 0,
    sets: reps.map((r, i) => ({
      id: `s${seq++}`, warmup: false, reps: r, at: at(date) + 1000 * i,
      weight: s.weights?.[i] ?? (s.weight === undefined ? kg(40) : s.weight), rir: i === reps.length - 1 ? (s.rir ?? null) : null,
    })),
  }
}
export function workout(routine: RoutineId, date: string, items: WorkoutItem[], extra: Partial<Workout> = {}): Workout {
  return {
    ...synced, id: `w${String(seq++).padStart(6, '0')}`, routine, localDate: date, startedAt: at(date, '18:00'), endedAt: at(date) + 60_000,
    bodyWeightKg: 70, pauses: [], effort: null, items, ...extra,
  }
}
export const full = (routine: RoutineId, date: string, specs: Record<string, ItemSpec> = {}, extra: Partial<Workout> = {}) =>
  workout(routine, date, ROUTINES[routine].map((s) => item(s.id, date, specs[s.id])), extra)
export const measure = (kind: Measure['kind'], date: string, kgValue: number, extra: Partial<Measure> = {}): Measure => ({
  ...synced, id: `m${seq++}`, kind, kg: kgValue, date, at: at(date, '07:00'), standard: true, device: '', ...extra,
})
export const entries = (slotId: string, specs: ItemSpec[]): Entry[] =>
  historyFor(specs[0].as ?? slotById(slotId).exerciseId, '', specs.map((s, i) => {
    const date = `2027-02-${String(1 + i * 3).padStart(2, '0')}`
    return workout('A', date, [item(slotId, date, s)])
  }))
export const input = (a: Partial<PlanInput> & { today: string }): PlanInput => ({
  workouts: [], measures: [], settings: {}, setChanges: [], painFrom: null, sore: null, ...a,
})
export const settingOf = (id: string, step?: Weight | null) => ({ ...settingFor({}, id), ...(step === undefined ? {} : { step }) })
