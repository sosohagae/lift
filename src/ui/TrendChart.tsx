import { daysBetween } from '@/rules/body'
import type { Measure } from '@/rules/types'

const W = 320
const H = 110
const PAD = 12

export function TrendChart({ points, label }: { points: Measure[]; label: string }) {
  if (points.length < 2) return null
  const values = points.map((p) => p.kg)
  const low = Math.min(...values)
  const span = Math.max(...values) - low || 1
  const days = daysBetween(points[0].date, points.at(-1)!.date) || 1
  const xy = points.map((p) => [
    PAD + (daysBetween(points[0].date, p.date) / days) * (W - 2 * PAD),
    H - PAD - ((p.kg - low) / span) * (H - 2 * PAD),
  ])
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={`${label} 추세, ${low}kg부터 ${low + (Math.max(...values) - low)}kg`}>
      <polyline points={xy.map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--sky)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {xy.map(([x, y], i) => <circle key={points[i].id} cx={x} cy={y} r="3.5" fill="var(--sky)" />)}
    </svg>
  )
}
