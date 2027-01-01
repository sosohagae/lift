import { addDays, daysBetween } from './body'
import { EXERCISES, isCore, muscleSets, ROUTINES, weighted } from './catalog'
import { effortOf, isMax } from './effort'
import { finished, itemStatus, workingSets } from './progression'
import { addedSets, buildToday, estimateMinutes, MIN_PER_SET, type PlanInput } from './session'
import type { Muscle, RoutineId } from './types'

/** 부위마다 1세트를 더할 종목 */
const TARGETS: Partial<Record<Muscle, { exerciseId: string; routine: 'A' | 'B' }>> = {
  chest: { exerciseId: 'chest_press', routine: 'B' },
  quad: { exerciseId: 'leg_extension', routine: 'B' },
  back: { exerciseId: 'barbell_row', routine: 'A' },
  sideDelt: { exerciseId: 'db_lateral', routine: 'A' },
  biceps: { exerciseId: 'db_curl', routine: 'B' },
}
const MAX_WEEKLY_SETS = 12
/** 60분에서 대기 5분을 남긴 기준 */
const MAX_MINUTES = 55

export type SetAdd = { exerciseId: string; muscle: Muscle; routine: RoutineId }

export function suggestSetAdd(a: PlanInput): SetAdd | null {
  const done = finished(a.workouts)
  const ago = (date: string) => daysBetween(date, a.today)
  const recent = done.filter((w) => ago(w.localDate) < 56)
  const activeWeeks = new Set(recent.map((w) => Math.floor(ago(w.localDate) / 7))).size
  const complete = recent.filter((w) => isCore(w.routine) && w.items.every((i) => itemStatus(i) === 'valid' && i.plan.mode === 'normal')).length
  if (activeWeeks < 6 || complete < 12 || a.sore === null || done.slice(-4).some((w) => isMax(effortOf(w)))) return null
  if (a.setChanges.some((c) => ago(c.acceptedOn) < 28)) return null

  const plans = (['A', 'B'] as const).flatMap((routine) => buildToday({ ...a, routine }).items)
  if (plans.some((p) => p.plan.pick || p.plan.mode === 'comeback')) return null

  // 실제로 한 대체 운동, 추가 세트, 선택일까지 센 7일 합계 중 가장 많은 값
  const month = done.filter((w) => ago(w.localDate) < 28)
  const weeklyMax = (muscle: Muscle) => Math.max(0, ...month.map(({ localDate: from }) => {
    const week = month.filter((w) => w.localDate >= from && w.localDate < addDays(from, 7))
    return weighted(muscleSets(week.flatMap((w) => w.items.map((i) => ({ exerciseId: i.exerciseId, sets: workingSets(i).length }))))[muscle])
  }))
  const minutes = (routine: RoutineId) => estimateMinutes(routine, ROUTINES[routine].map((slot) =>
    ({ slot, exerciseId: slot.exerciseId, sets: slot.sets + addedSets(a.setChanges, slot.id) })), a.settings, a.workouts)

  const found = (Object.keys(TARGETS) as Muscle[]).flatMap((muscle) => {
    const target = TARGETS[muscle]!
    const mine = plans.filter((p) => EXERCISES[p.exerciseId].primary.includes(muscle))
    const busy = mine.some((p) => p.rec.action === 'increase' || p.rec.alternative?.kind === 'increase' || p.rec.alternative?.kind === 'decrease')
    const ok = mine.some((p) => p.rec.stalled) && !busy && !a.sore!.includes(muscle) &&
      weeklyMax(muscle) + 1 <= MAX_WEEKLY_SETS && minutes(target.routine) + MIN_PER_SET <= MAX_MINUTES
    return ok ? [{ ...target, muscle }] : []
  })
  return found[0] ?? null
}
