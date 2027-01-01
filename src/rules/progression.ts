import { assistAdjustment, daysBetween } from './body'
import { SHORT_GAP } from './comeback'
import { effortOf, isMax } from './effort'
import { effectiveKg, relativeChange, sameWeight, stepWeight } from './load'
import type { Effort, Exercise, ExerciseSetting, Measure, Muscle, SetRecord, Slot, Weight, Workout, WorkoutItem } from './types'

export type Entry = {
  workoutId: string
  date: string
  at: number
  bodyWeightKg: number | null
  effort: Effort | null
  item: WorkoutItem
}
export type ComebackPhase = 'none' | 'short' | 'long' | 'restore' | 'retry'
export type Recommendation = {
  action: 'baseline' | 'manual' | 'increase' | 'hold' | 'retest' | 'comeback' | 'restore' | 'retry'
  /** manual인데 비어 있으면 아무 무게도 채우지 않고 직접 고르게 한다 */
  weight: Weight | null
  /** 올렸을 때만, 올리기 전 무게 */
  previous: Weight | null
  repMin: number
  repMax: number
  repGoals?: number[]
  targetRir: [number, number]
  reason: string
  stalled: boolean
  /** 같은 조건의 직전 기록보다 총 횟수가 줄었다 */
  declined: boolean
  alternative: { kind: 'increase' | 'decrease' | 'bigIncrease' | 'assistAdjust'; weight: Weight } | null
}

const MAX_STEP = 0.1 + 1e-9
const COMEBACK_RATIO = 0.925
/** 같은 조건의 정상 기록이 이만큼 쌓여야 자동으로 올린다 */
const BASELINE = 2
const REP_CEILING = { compound: 15, isolation: 20 }

export const finished = (workouts: Workout[]) =>
  workouts
    .filter((w) => w.endedAt !== null && w.deletedAt === null)
    .sort((a, b) => a.endedAt! - b.endedAt! || a.id.localeCompare(b.id))

export const workingSets = (item: WorkoutItem) => item.sets.filter((s) => !s.warmup)
/** 계획보다 더 한 세트는 판정에 쓰지 않는다. */
export const judged = (item: WorkoutItem) => workingSets(item).slice(0, item.plan.sets)

export function historyFor(exerciseId: string, equipment: string, workouts: Workout[], unit?: Weight['unit']): Entry[] {
  return finished(workouts).flatMap((w) =>
    w.items
      .filter((i) => i.exerciseId === exerciseId && i.equipment === equipment)
      .filter((i) => !unit || workingSets(i).every((s) => !s.weight || s.weight.unit === unit))
      .map((item) => ({
        workoutId: w.id, date: w.localDate, at: w.endedAt!, bodyWeightKg: w.bodyWeightKg, effort: effortOf(w), item,
      })),
  )
}

export function itemStatus(item: WorkoutItem): 'ignored' | 'hold' | 'mixed' | 'valid' {
  if (item.stop === 'pain' || item.stop === 'form' || item.stop === 'condition') return 'hold'
  const sets = judged(item)
  if (item.stop || sets.length === 0 || sets.length < item.plan.sets) return 'ignored'
  return sets.every((s) => sameWeight(s.weight, sets[0].weight)) ? 'valid' : 'mixed'
}

export const isSore = (e: Exercise, sore: Muscle[] | null) => !!sore && e.primary.some((m) => sore.includes(m))

const isHarder = (a: Weight, b: Weight, load: Exercise['load']) => (load === 'assist' ? a.value < b.value : a.value > b.value)

/** 같은 날 두 번 이상(1세트 계획은 한 번) 하한을 채운 가장 어려운 무게. 그런 날이 없으면 마지막으로 정상 완료한 무게. */
export function confirmedWeight(history: Entry[], load: Exercise['load']): Weight | null {
  for (const { item } of history.toReversed()) {
    if (!['valid', 'mixed'].includes(itemStatus(item))) continue
    const passed = judged(item).flatMap((s) => (s.weight && s.reps >= item.plan.repMin ? [s.weight] : []))
    const repeated = passed.filter((w) => passed.filter((v) => sameWeight(v, w)).length >= Math.min(2, item.plan.sets))
    if (repeated.length) return repeated.reduce((a, b) => (isHarder(b, a, load) ? b : a))
  }
  const last = history.findLast((e) => itemStatus(e.item) === 'valid')
  return last ? judged(last.item)[0].weight : null
}

const totalReps = (e: Entry) => judged(e.item).reduce((n, s) => n + s.reps, 0)
const lastRir = (e: Entry) => judged(e.item).at(-1)!.rir
const hitCap = (e: Entry) => judged(e.item).every((s) => s.reps >= e.item.plan.repMax)
const isShort = (e: Entry) => (s: SetRecord) => s.reps < e.item.plan.repMin
const missed = (e: Entry) => {
  const sets = judged(e.item)
  return isShort(e)(sets[0]) || sets.filter(isShort(e)).length >= Math.ceil(sets.length / 2)
}

/** 마지막 기록과 무게, 횟수 범위가 같은 연속 이력 */
function sameRun(own: Entry[]): Entry[] {
  const last = own.at(-1)!
  const other = own.findLastIndex((e) => itemStatus(e.item) !== 'valid' || e.item.plan.repMax !== last.item.plan.repMax ||
    !sameWeight(judged(e.item)[0].weight, judged(last.item)[0].weight))
  return own.slice(other + 1)
}

/** 여유가 4회 이상이면 세트마다, 1~3회면 가장 적게 한 세트에만 1회를 더한다. */
function pushReps(reps: number[], rir: number | null, repMax: number): number[] {
  if (!rir) return reps
  const lowest = reps.indexOf(Math.min(...reps))
  return reps.map((n, i) => (rir === 4 || i === lowest ? Math.max(n, Math.min(n + 1, repMax)) : n))
}

export function recommend(a: {
  slot: Slot
  exercise: Exercise
  setting: ExerciseSetting
  history: Entry[]
  phase: ComebackPhase
  bodyKg: number | null
  measures: Measure[]
  today: string
  /** 줄이지 않았을 때의 세트 수. 이만큼 한 기록끼리만 비교한다 */
  baseSets: number
  sore: Muscle[] | null
  /** 아파서 쉰 뒤 아직 다시 하지 않았다 */
  painful: boolean
  /** 오늘 무게와 횟수를 늘리지 않는 이유 */
  hold: string | null
}): Recommendation {
  const { slot, exercise, setting, phase, bodyKg, baseSets } = a
  const { load } = exercise
  const { step } = setting
  const history = a.history.filter((e) => itemStatus(e.item) !== 'ignored')
  const last = history.at(-1)

  // 통증, 중단, 복귀 뒤에는 기준을 새로 쌓는다.
  const fresh = history.slice(history.findLastIndex((e) => itemStatus(e.item) === 'hold' || e.item.plan.mode === 'comeback') + 1)
  // 다른 자리에서만 해 본 대체 종목은 그 종목의 횟수 범위를 따른다.
  const { repMin } = last && exercise.id !== slot.exerciseId ? last.item.plan : slot
  const own = fresh.filter(({ item }) => item.slotId === slot.id && item.plan.sets === baseSets && item.plan.repMin === repMin)
  const ref = own.at(-1)
  const baseRange = { repMin, repMax: repMin + slot.repMax - slot.repMin }
  const lowest = Array<number>(baseSets).fill(repMin)

  const make = (action: Recommendation['action'], weight: Weight | null, reason: string, extra: Partial<Recommendation> = {}): Recommendation => ({
    action, weight, reason, ...baseRange, previous: null, targetRir: exercise.kind === 'compound' ? [2, 3] : [1, 3],
    stalled: false, declined: false, alternative: null, ...extra,
  })

  if (a.painful || last?.item.stop === 'pain') return make('manual', null, '아팠던 종목이에요. 아프지 않은 가벼운 무게를 직접 골라요', { targetRir: [3, 4] })
  if (!last) return make('baseline', setting.start ?? exercise.start, '첫 기록이에요. 2~3회 더 할 수 있는 무게로 기준을 잡아요', { targetRir: [2, 3] })

  const confirmed = confirmedWeight(history, load)
  if (itemStatus(last.item) === 'hold') return make('manual', confirmed, '지난번에 중간에 멈췄어요. 할 수 있는 무게를 직접 골라요')
  if (!confirmed && load !== 'bodyweight') return make('manual', null, '아직 두 번 이상 해낸 무게가 없어요. 할 수 있는 무게를 직접 골라요')

  const light = { repGoals: lowest, targetRir: [3, 4] as [number, number] }
  if (phase === 'short') return make('comeback', confirmed, '쉬었다 돌아온 날이에요. 무게는 그대로, 3회쯤 여유를 남겨요', { ...light, targetRir: [3, 3] })
  if (phase === 'long') {
    const lighter = confirmed && lighterForComeback(confirmed, step, load, bodyKg)
    return lighter || load === 'bodyweight'
      ? make('comeback', lighter, '오래 쉬어서 조금 가볍게 시작해요', light)
      : make('manual', null, '오래 쉬었어요. 평소보다 가벼운 무게를 직접 골라요', light)
  }
  if (phase === 'restore' || phase === 'retry') {
    const weight = confirmedWeight([last], load) ?? confirmed
    if (phase === 'restore') return make('restore', weight, '복귀를 잘 마쳤어요. 같은 무게로 원래 세트 수대로 해요')
    if (!weight || !judged(last.item).some(isShort(last))) return make('retry', weight, '아직 회복을 확인하지 못했어요. 같은 무게로 한 번 더 가볍게 해요', light)
    const easier = step && stepWeight(weight, step, load, 'easier')
    const change = easier && relativeChange(weight, easier, load, bodyKg)
    return change && change <= MAX_STEP
      ? make('retry', easier, '지난번에 횟수가 모자랐어요. 무게를 한 단계 낮춰 다시 확인해요', light)
      : make('manual', null, '지난번에 횟수가 모자랐어요. 더 가벼운 무게를 직접 골라요', light)
  }

  if (!ref) return make('hold', confirmed, '이 세트 수로는 처음이에요. 확인한 무게로 기준을 잡아요')
  const keepRange = { repMin: ref.item.plan.repMin, repMax: ref.item.plan.repMax }
  if (itemStatus(ref.item) === 'mixed') {
    return make('retest', confirmedWeight(own, load) ?? confirmed, '지난번 세트마다 무게가 달랐어요. 확인한 무게로 다시 해요', keepRange)
  }

  const run = sameRun(own)
  const before = run.at(-2)
  const [first, ...later] = run.slice(-3)
  const rir = lastRir(ref)
  const easierNow = rir !== null && first && lastRir(first) !== null && rir > lastRir(first)!
  const stalled = later.length === 2 && later.every((e) => totalReps(e) <= totalReps(first)) && !easierNow
  const declined = !!before && totalReps(ref) < totalReps(before)
  const weight = judged(ref.item)[0].weight
  const reps = judged(ref.item).map((s) => s.reps)
  const done = (action: Recommendation['action'], w: Weight | null, reason: string, extra: Partial<Recommendation> = {}) =>
    make(action, w, reason, { ...keepRange, repGoals: reps, stalled, declined, ...extra })

  if (a.hold) return done('hold', weight, a.hold)
  if (rir === 0 && !missed(ref)) return done('hold', weight, '지난번 마지막 세트에 여유가 없었어요. 같은 무게와 횟수로 한 번 더 해요')

  if (hitCap(ref)) {
    if (own.filter((e) => itemStatus(e.item) === 'valid').length < BASELINE) {
      return done('hold', weight, '기준을 잡는 중이에요. 같은 무게로 한 번 더 해요')
    }
    const twice = !!before && hitCap(before) && lastRir(before) !== 0
    // 최대 강도였으면 여유와 회복을 모두 확인했을 때만 올린다. 점수만 보고 올리거나 영영 막지 않는다.
    if (isMax(ref.effort) && !(twice && rir !== null && a.sore)) {
      return done('hold', weight, '모든 세트를 채웠지만 지난 운동이 최대 강도였어요. 같은 무게로 한 번 더 해요')
    }
    if (rir === null && !(twice && !isMax(before.effort))) return done('hold', weight, '모든 세트를 채웠어요. 한 번 더 채우면 무게를 올려요')
    if (load === 'bodyweight') return done('manual', null, '모든 세트를 채웠어요. 더 어렵게 하려면 기구로 바꿔요')
    const next = weight && step && stepWeight(weight, step, load, 'harder')
    const change = weight && next && relativeChange(weight, next, load, bodyKg)
    if (!next || !change) return done('manual', weight, '모든 세트를 채웠어요. 다음 무게는 직접 골라요')
    if (change <= MAX_STEP) {
      return daysBetween(last.date, a.today) >= SHORT_GAP
        ? done('hold', weight, '무게를 올릴 차례지만 이 종목은 일주일 넘게 쉬었어요. 준비 세트가 가벼우면 올려요', { alternative: { kind: 'increase', weight: next } })
        : done('increase', next, `지난번에 모든 세트를 ${keepRange.repMax}회 채웠어요`, { ...baseRange, repGoals: lowest, previous: weight })
    }
    const ceiling = REP_CEILING[exercise.kind]
    if (keepRange.repMax < ceiling) {
      const repMax = Math.min(ceiling, keepRange.repMax + 2)
      return done('hold', weight, `다음 단계는 무게 차이가 커서 ${repMax}회까지 횟수부터 늘려요`, { repMax, repGoals: pushReps(reps, rir ?? 1, repMax) })
    }
    return done('manual', weight, '횟수는 충분히 늘었어요. 무게를 올린다면 첫 세트로 확인해요', { alternative: { kind: 'bigIncrease', weight: next } })
  }

  if (missed(ref) && before && missed(before)) {
    const easier = weight && step && stepWeight(weight, step, load, 'easier')
    const change = weight && easier && relativeChange(weight, easier, load, bodyKg)
    return easier && change && change <= MAX_STEP
      ? done('hold', weight, '두 번 연속 횟수가 모자랐어요. 충분히 쉬었다면 무게를 한 단계 낮춰 보세요', { alternative: { kind: 'decrease', weight: easier } })
      : done('manual', weight, '두 번 연속 횟수가 모자랐어요. 무게를 직접 맞춰요')
  }
  if (judged(ref.item).some(isShort(ref))) return done('hold', weight, '지난번 횟수가 조금 모자랐어요. 같은 무게로 충분히 쉬면서 해요')

  const net = weight && load === 'assist' ? effectiveKg(weight, load, ref.bodyWeightKg) : null
  const adjusted = net !== null && weight && step ? assistAdjustment(weight, step, net, a.measures, a.today) : null
  const alternative = adjusted && { kind: 'assistAdjust' as const, weight: adjusted }
  if (isMax(ref.effort)) return done('hold', weight, '지난 운동이 최대 강도였어요. 지난번만큼만 해도 충분해요', { alternative })
  if (rir === null) return done('hold', weight, '지난번과 같은 횟수를 하고, 힘이 남으면 1회만 더 해요', { alternative })
  // 체중 보정과 횟수 늘리기를 한꺼번에 하지 않는다.
  return done('hold', weight, rir === 4 ? '이 종목은 여유가 많았어요. 세트마다 1회씩 더 해요' : '지난번보다 총 1회만 더 해요', {
    alternative, repGoals: alternative ? reps : pushReps(reps, rir, keepRange.repMax),
  })
}

function lighterForComeback(from: Weight, step: Weight | null, load: Exercise['load'], bodyKg: number | null): Weight | null {
  const base = effectiveKg(from, load, bodyKg)
  if (!step || !base) return null
  let best: { weight: Weight; off: number } | null = null
  let weight = stepWeight(from, step, load, 'easier')
  while (weight) {
    const ratio = effectiveKg(weight, load, bodyKg)! / base
    // 한 번에 10% 넘게 바꾸는 것은 직접 고르게 한다.
    if (1 - ratio > MAX_STEP) break
    const off = Math.abs(ratio - COMEBACK_RATIO)
    // 동률이면 쉬운 쪽
    if (!best || off <= best.off + 1e-9) best = { weight, off }
    weight = stepWeight(weight, step, load, 'easier')
  }
  return best?.weight ?? null
}
