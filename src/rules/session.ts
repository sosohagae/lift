import { addDays, bodyRef, daysBetween, median } from './body'
import { EXERCISES, isCore, ROUTINES } from './catalog'
import { comebackPhase, SHORT_GAP } from './comeback'
import { effortOf, isMax } from './effort'
import { finished, historyFor, isSore, itemStatus, judged, recommend, type Recommendation, workingSets } from './progression'
import type { ExerciseSetting, ItemPlan, Measure, Muscle, RoutineId, SetChange, Slot, Workout, WorkoutItem } from './types'

export type PlannedItem = { slot: Slot; exerciseId: string; plan: ItemPlan; rec: Recommendation; painful: boolean }
export type TodayPlan = {
  routine: RoutineId
  items: PlannedItem[]
  estimatedMin: number
  kcal: number | null
  gapDays: number | null
  painful: boolean
  notice: 'comeback' | 'overload' | 'worn' | 'intro' | 'extra' | null
}
export type PlanInput = {
  workouts: Workout[]
  measures: Measure[]
  settings: Record<string, ExerciseSetting>
  setChanges: SetChange[]
  today: string
  routine?: RoutineId
  /** 아파서 쉬었다고 표시한 날. 그 뒤로 다시 하지 않은 종목은 무게를 직접 고른다 */
  painFrom: string | null
  /** 아직 피곤한 부위. null은 답하지 않음 */
  sore: Muscle[] | null
  /** 추천과 다르게 원래 세트로 하거나(full) 1세트씩 줄인다(cut) */
  volume?: 'full' | 'cut'
}

const MET = 3.5
/** 준비 세트까지 셌을 때 세트 하나에 걸리는 시간의 어림값. 이동과 대기가 들어 있다. */
export const MIN_PER_SET = 3.4
export const WARMUP_REST_SEC = 60
/** 최대 강도로 운동한 뒤 이 날짜 안에 다시 하면 피곤한 부위의 세트를 줄인다 */
const WORN_DAYS = 3
const WARN_DECLINES = 3

export const settingFor = (settings: PlanInput['settings'], exerciseId: string): ExerciseSetting =>
  settings[exerciseId] ?? { step: EXERCISES[exerciseId].defaultStep, equipment: '', restSec: null, start: null }

/** 늘린 세트는 핵심 루틴에만 적용한다. 선택일 자리는 ID가 달라 해당하지 않는다. */
export const addedSets = (changes: SetChange[], slotId: string) => changes.filter((c) => c.exerciseId === slotId).length

function dayState(workouts: Workout[], today: string) {
  const done = finished(workouts)
  const last = done.at(-1)
  const gapDays = last ? daysBetween(last.localDate, today) : null
  const max = !!last && isMax(effortOf(last))
  return { done, gapDays, max, resting: gapDays !== null && gapDays >= SHORT_GAP, worn: max && gapDays! <= WORN_DAYS }
}

const isOptionalSlot = (slotId: string) => [...ROUTINES.C, ...ROUTINES.D].some((s) => s.id === slotId)

/** 선택일 종목은 1세트로 시작한다. 그 뒤 A와 B를 모두 무리 없이 마치면 원래 세트로 늘린다. */
function isIntro(slot: Slot, exerciseId: string, done: Workout[]): boolean {
  if (!isOptionalSlot(slot.id)) return false
  const tried = done.filter((w) => !isCore(w.routine) && w.items.some((i) => i.exerciseId === exerciseId && itemStatus(i) === 'valid'))
  if (!tried.length) return true
  if (tried.some((w) => w.items.some((i) => i.exerciseId === exerciseId && i.plan.sets >= slot.sets && itemStatus(i) === 'valid'))) return false
  return !(['A', 'B'] as const).every((routine) => {
    const next = done.findLast((w) => w.routine === routine && w.endedAt! > tried[0].endedAt!)
    return next && !isMax(effortOf(next)) && next.items.every((i) => itemStatus(i) !== 'hold' && judged(i).every((s) => s.reps >= i.plan.repMin))
  })
}

export function planItem(a: PlanInput & { slot: Slot; exerciseId: string }): PlannedItem {
  const { slot, exerciseId, workouts, today } = a
  const exercise = EXERCISES[exerciseId]
  const setting = settingFor(a.settings, exerciseId)
  const unit = setting.step?.unit
  const day = dayState(workouts, today)
  const history = historyFor(exerciseId, setting.equipment, workouts, unit)
  const phase = comebackPhase(exerciseId, setting.equipment, workouts, today, unit, a.sore)
  const sore = isSore(exercise, a.sore)
  const cut = day.resting || a.volume === 'cut' || (a.volume !== 'full' && ((day.worn && sore) || isIntro(slot, exerciseId, day.done)))
  const baseSets = slot.sets + addedSets(a.setChanges, slot.id)
  const comeback = ['short', 'long', 'retry'].includes(phase)
  const sets = comeback || cut ? Math.max(1, baseSets - 1) : baseSets
  const painful = a.painFrom !== null && !history.some((e) => e.date >= a.painFrom! && ['valid', 'mixed'].includes(itemStatus(e.item)))
  const rec = recommend({
    slot, exercise, setting, phase, today, history, baseSets, painful, sore: a.sore, measures: a.measures,
    bodyKg: bodyRef(a.measures, today).kg,
    hold: sore ? '아직 피곤한 부위라 무게와 횟수를 늘리지 않아요' : sets < baseSets ? '세트를 줄인 날이라 무게와 횟수를 늘리지 않아요' : null,
  })
  // 세트를 아직 되돌리지 못했으면 복귀가 끝난 것으로 남기지 않는다.
  const mode = comeback || (phase === 'restore' && sets < baseSets) ? 'comeback' : sets < baseSets ? 'reduced' : 'normal'
  return {
    slot, exerciseId, painful, rec: day.worn && sore ? { ...rec, targetRir: [3, 3] } : rec,
    plan: {
      weight: rec.weight, baseSets, sets, repMin: rec.repMin, repMax: rec.repMax, mode,
      ...(rec.repGoals && { repGoals: rec.repGoals.slice(0, sets) }),
      ...(rec.action === 'manual' && !rec.weight && exercise.load !== 'bodyweight' && { pick: true }),
    },
  }
}

export const restFor = (slot: Slot, setting: ExerciseSetting) => setting.restSec ?? slot.restSec
const warmupsOf = (slot: Slot) => (slot.warmup ? 1 : 0)
type Sized = { slot: Slot; exerciseId: string; sets: number }

/** 같은 종목을 같은 순서로 계획대로 마친 기록이 3회 쌓이면 실제 시간의 중앙값을 쓴다. */
export function estimateMinutes(routine: RoutineId, items: Sized[], settings: PlanInput['settings'], workouts: Workout[]): number {
  const shape = items.map((i) => `${i.exerciseId}:${i.sets}:${warmupsOf(i.slot)}`).join()
  const same = finished(workouts)
    .filter((w) => w.routine === routine && w.items.map((i) => `${i.exerciseId}:${workingSets(i).length}:${i.sets.length - workingSets(i).length}`).join() === shape)
    .filter((w) => w.items.every((i) => !i.stop))
    .flatMap((w) => activeMinutes(w) ?? [])
    .slice(-3)
  if (same.length === 3) return Math.round(median(same))
  const minutes = items.map(({ slot, exerciseId, sets }) =>
    (sets + warmupsOf(slot)) * MIN_PER_SET + ((sets - 1) * (restFor(slot, settingFor(settings, exerciseId)) - slot.restSec)) / 60)
  return Math.round(minutes.reduce((a, b) => a + b, 0))
}

const monday = (date: string) => addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7))

/** 핵심은 마지막 A/B의 반대쪽. 이번 주(월요일부터)에 A와 B를 모두 정상으로 했으면 선택일을 권한다. */
function suggestRoutine(done: Workout[], today: string, skipOptional: boolean): RoutineId {
  const week = done.filter((w) => w.localDate >= monday(today))
  const has = (r: RoutineId) => week.some((w) => w.routine === r)
  const comeback = week.some((w) => w.items.some((i) => i.plan.mode === 'comeback'))
  if (has('A') && has('B') && !skipOptional && !comeback && !(has('C') && has('D'))) return has('C') ? 'D' : 'C'
  return done.findLast((w) => isCore(w.routine))?.routine === 'A' ? 'B' : 'A'
}

export function buildToday(a: PlanInput): TodayPlan {
  const day = dayState(a.workouts, a.today)
  const plan = (routine: RoutineId) => ROUTINES[routine].map((slot) => planItem({ ...a, slot, exerciseId: slot.exerciseId }))
  const declined = [...plan('A'), ...plan('B')].filter((i) => i.rec.declined).length
  const overload = declined >= WARN_DECLINES && (day.max || !!a.sore?.length)
  const suggested = suggestRoutine(day.done, a.today, overload || day.resting)
  const routine = a.routine ?? suggested

  const pressed = day.done.some((w) => !isCore(w.routine) && w.localDate >= monday(a.today) && w.items.some((i) => i.exerciseId === 'leg_press' && workingSets(i).length))
  // 선택일에는 피곤한 부위와, 이번 주 다른 선택일에 이미 한 레그 프레스를 뺀다.
  const items = plan(routine).filter((i) => isCore(routine) || (!isSore(EXERCISES[i.exerciseId], a.sore) && !(pressed && i.exerciseId === 'leg_press')))
  const estimatedMin = estimateMinutes(routine, items.map((i) => ({ ...i, sets: i.plan.sets })), a.settings, a.workouts)
  const notice = day.resting || items.some((i) => i.plan.mode === 'comeback') ? 'comeback'
    : overload ? 'overload'
    : day.worn && a.sore?.length !== 0 ? 'worn'
    : items.some((i) => isIntro(i.slot, i.exerciseId, day.done)) ? 'intro'
    : !isCore(routine) && routine === suggested ? 'extra' : null
  return {
    routine, items, estimatedMin, notice,
    painful: items.some((i) => i.painful),
    kcal: grossKcal(bodyRef(a.measures, a.today).kg, estimatedMin),
    gapDays: day.gapDays,
  }
}

export type QueuedSet = { slotId: string; warmup: boolean }

/** 종목마다 준비 세트, 본세트 순서로 하나씩 끝낸다. */
const setQueue = (items: WorkoutItem[]): QueuedSet[] =>
  items.flatMap((i) => [
    ...Array.from({ length: i.warmups }, () => ({ slotId: i.slotId, warmup: true })),
    ...Array.from({ length: i.plan.sets + i.extraSets }, () => ({ slotId: i.slotId, warmup: false })),
  ])

/** 저장된 기록만 보고 다음에 할 세트를 찾는다. 앱을 다시 켜도 같은 자리다. */
export function nextSet(workout: Workout): QueuedSet | null {
  const done = new Map<string, number>()
  const key = (slotId: string, warmup: boolean) => `${slotId}:${warmup}`
  for (const i of workout.items) for (const s of i.sets) done.set(key(i.slotId, s.warmup), (done.get(key(i.slotId, s.warmup)) ?? 0) + 1)
  for (const q of setQueue(workout.items)) {
    if (workout.items.find((i) => i.slotId === q.slotId)!.stop) continue
    const left = done.get(key(q.slotId, q.warmup)) ?? 0
    if (left === 0) return q
    done.set(key(q.slotId, q.warmup), left - 1)
  }
  return null
}

export const lastSetAt = (w: Workout) => {
  const times = w.items.flatMap((i) => i.sets.map((s) => s.at))
  return times.length ? Math.max(...times) : null
}

/** 이동과 기다린 시간은 넣고 일시정지만 뺀다. */
export function minutesUntil(w: Workout, end: number): number {
  const paused = w.pauses.reduce((n, p) => n + Math.max(0, Math.min(p.to ?? end, end) - p.from), 0)
  return Math.max(0, end - w.startedAt - paused) / 60_000
}
export function activeMinutes(w: Workout): number | null {
  const end = lastSetAt(w)
  return end === null ? null : minutesUntil(w, end)
}

const CHECK_MIN = 45
const TARGET_MIN = 58
export const LIMIT_MIN = 60
/** 시간이 모자랄 때 먼저 뺄 종목. 나머지는 뒤에 하는 종목부터 뺀다. */
const TRIM_FIRST = ['db_lateral', 'db_curl', 'barbell_row', 'ohp']

/** 45분부터 지금 속도로 끝나는 시각을 다시 센다. 60분 안에 못 끝내면 뺄 세트 하나를 고른다. */
export function timeCheck(w: Workout, now: number): { kind: 'end' } | { kind: 'trim'; slotId: string; endMin: number } | null {
  const elapsed = minutesUntil(w, now)
  const queued = (i: WorkoutItem) => (i.stop ? 0 : Math.max(0, i.plan.sets + i.extraSets - workingSets(i).length))
  const left = w.items.reduce((n, i) => n + queued(i), 0)
  if (!left || elapsed < CHECK_MIN) return null
  if (elapsed >= LIMIT_MIN) return { kind: 'end' }
  const done = w.items.reduce((n, i) => n + i.sets.length, 0)
  const endMin = elapsed + left * (done ? elapsed / done : MIN_PER_SET)
  if (endMin <= TARGET_MIN) return null
  const order = (i: WorkoutItem) => {
    const first = TRIM_FIRST.indexOf(i.slotId)
    return first < 0 ? TRIM_FIRST.length + w.items.length - w.items.indexOf(i) : first
  }
  const [cut] = w.items.filter(queued).sort((a, b) => b.extraSets - a.extraSets || order(a) - order(b))
  return { kind: 'trim', slotId: cut.slotId, endMin: Math.round(endMin) }
}

export const grossKcal = (bodyKg: number | null, minutes: number | null) =>
  bodyKg && minutes ? 10 * Math.round((MET * bodyKg * minutes) / 60 / 10) : null

