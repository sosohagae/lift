import { daysBetween } from './body'
import { EXERCISES } from './catalog'
import { isHard } from './effort'
import { type ComebackPhase, finished, historyFor, isSore, itemStatus, judged } from './progression'
import type { Muscle, Weight, Workout } from './types'

export const SHORT_GAP = 8
export const LONG_GAP = 21
const COMEBACK_RIR = 3

export function comebackPhase(
  exerciseId: string, equipment: string, workouts: Workout[], today: string, unit?: Weight['unit'], sore: Muscle[] | null = null,
): ComebackPhase {
  // 일정 때문에 줄이거나 다른 종목으로 바꾼 날은 복귀를 마친 것으로 보지 않는다.
  const last = historyFor(exerciseId, equipment, workouts, unit)
    .filter((e) => ['valid', 'mixed'].includes(itemStatus(e.item)))
    .at(-1)
  if (!last) return 'none'

  const later = finished(workouts).filter((w) => w.endedAt! > last.at).map((w) => w.localDate)
  const dates = [last.date, ...later, today]
  // 이 종목이 오래 비었으면 전체 공백이 짧아도 긴 복귀다.
  if (daysBetween(last.date, today) >= LONG_GAP) return 'long'
  if (dates.slice(1).some((d, i) => daysBetween(dates[i], d) >= SHORT_GAP)) return 'short'

  if (last.item.plan.mode !== 'comeback') return 'none'
  const sets = judged(last.item)
  const rir = sets.at(-1)!.rir
  const passed = sets.every((s) => s.reps >= last.item.plan.repMin) && (rir === null || rir >= COMEBACK_RIR) && !isHard(last.effort)
  // 회복을 답하지 않았으면 확인할 수 없으니 줄인 계획을 유지한다.
  return passed && sore !== null && !isSore(EXERCISES[exerciseId], sore) ? 'restore' : 'retry'
}
