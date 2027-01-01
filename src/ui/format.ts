import type { Exercise, ItemPlan, Weight } from '@/rules/types'

export function formatWeight(w: Weight | null, load: Exercise['load']): string {
  if (load === 'bodyweight') return '맨몸'
  if (!w) return '첫날 설정'
  if (load === 'assist') return `추 ${w.value}`
  return `${load === 'perHand' ? '한 손 ' : ''}${w.value}${w.unit}`
}
export const planWeight = (p: ItemPlan, load: Exercise['load']) => (p.pick && !p.weight ? '직접 고르기' : formatWeight(p.weight, load))
export const unitLabel = (load: Exercise['load'], w: Weight | null) =>
  load === 'assist' ? '추 번호' : load === 'bodyweight' ? '' : (w?.unit ?? 'kg')

const day = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', timeZone: 'UTC' })
const weekday = new Intl.DateTimeFormat('ko-KR', { weekday: 'short', timeZone: 'UTC' })
const utc = (date: string) => new Date(`${date}T00:00:00Z`)
export const formatDay = (date: string) => day.format(utc(date))
export const formatDayFull = (date: string) => `${formatDay(date)} ${weekday.format(utc(date))}`
export const formatClock = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`
