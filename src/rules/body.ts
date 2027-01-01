import { toKg } from './load'
import type { Measure, Weight } from './types'

const dayNumber = (date: string) => Date.parse(`${date}T00:00:00Z`) / 86_400_000
export const daysBetween = (from: string, to: string) => dayNumber(to) - dayNumber(from)
export const addDays = (date: string, days: number) =>
  new Date((dayNumber(date) + days) * 86_400_000).toISOString().slice(0, 10)
export const median = (list: number[]) => {
  const s = [...list].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}
const mean = (a: number, b: number) => (a + b) / 2

const upTo = (measures: Measure[], kind: Measure['kind'], today: string) =>
  measures
    .filter((m) => m.kind === kind && m.deletedAt === null && m.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.at - b.at)

export function bodyRef(measures: Measure[], today: string): { kg: number | null; status: 'stable' | 'provisional' | 'none' } {
  const recent = upTo(measures, 'weight', today).filter((m) => daysBetween(m.date, today) <= 30)
  const standard = recent.filter((m) => m.standard)
  const byDay = new Map(standard.filter((m) => daysBetween(m.date, today) <= 6).map((m) => [m.date, m.kg]))
  if (byDay.size >= 3) return { kg: median([...byDay.values()]), status: 'stable' }
  // 표준 측정이 없으면 직접 입력한 값(첫 실행의 체중 등)이라도 임시로 쓴다.
  const last = standard.at(-1) ?? recent.at(-1)
  return last ? { kg: last.kg, status: 'provisional' } : { kg: null, status: 'none' }
}

export function muscleTrend(measures: Measure[], today: string): { status: 'insufficient' | 'uncertain' | 'up' | 'down'; diffKg: number | null } {
  const list = upTo(measures, 'muscle', today).filter((m) => daysBetween(m.date, today) <= 84)
  if (list.length < 3 || daysBetween(list[0].date, list.at(-1)!.date) < 56) return { status: 'insufficient', diffKg: null }
  const diffKg = mean(list.at(-1)!.kg, list.at(-2)!.kg) - mean(list[0].kg, list[1].kg)
  return { status: Math.abs(diffKg) <= 1 ? 'uncertain' : diffKg > 0 ? 'up' : 'down', diffKg }
}

/** 체중이 변해 순부하가 달라졌을 때, 원래 순부하에 가장 가까운 추 번호. 바꿀 필요가 없으면 null. */
export function assistAdjustment(current: Weight, step: Weight, netKg: number, measures: Measure[], today: string): Weight | null {
  const days = [...new Set(upTo(measures, 'weight', today).filter((m) => m.standard).map((m) => m.date))].slice(-2)
  const refs = days.map((d) => bodyRef(measures, d))
  const stepKg = toKg(step)
  const gaps = refs.map((r) => (r.status === 'stable' ? r.kg! - netKg - toKg(current) : null))
  if (gaps.length < 2 || gaps.some((g) => g === null || Math.abs(g) <= stepKg / 2)) return null
  // 늘었다 줄었다 한 것은 체중 변화로 보지 않는다.
  if (gaps[0]! > 0 !== gaps[1]! > 0) return null
  // 동률이면 보조가 큰 쪽
  const steps = Math.floor(gaps[1]! / stepKg + 0.5)
  const perStep = step.unit === current.unit ? step.value : stepKg / toKg({ value: 1, unit: current.unit })
  const value = Math.max(0, Math.round((current.value + steps * perStep) * 1000) / 1000)
  return value === current.value ? null : { value, unit: current.unit }
}
