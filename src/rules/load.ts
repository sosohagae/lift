import type { Exercise, Weight } from './types'

const KG_PER_LB = 0.45359237
const tidy = (n: number) => Math.round(n * 1000) / 1000

export const toKg = (w: Weight) => (w.unit === 'kg' ? w.value : w.value * KG_PER_LB)
const convert = (w: Weight, unit: Weight['unit']) =>
  w.unit === unit ? w.value : unit === 'kg' ? toKg(w) : w.value / KG_PER_LB

export function stepWeight(w: Weight, step: Weight, load: Exercise['load'], dir: 'harder' | 'easier'): Weight | null {
  const up = (dir === 'harder') !== (load === 'assist')
  const value = tidy(w.value + (up ? 1 : -1) * convert(step, w.unit))
  if (value < 0 || (value === 0 && load !== 'assist')) return null
  return { value, unit: w.unit }
}

/** 같은 기구끼리만 비교하는 값. 어시스트는 체중에서 보조량을 뺀 근사값이다. */
export function effectiveKg(w: Weight, load: Exercise['load'], bodyKg: number | null): number | null {
  if (load === 'bodyweight') return null
  if (load !== 'assist') return toKg(w)
  return bodyKg === null ? null : bodyKg - toKg(w)
}

export function relativeChange(from: Weight, to: Weight, load: Exercise['load'], bodyKg: number | null): number | null {
  const a = effectiveKg(from, load, bodyKg)
  const b = effectiveKg(to, load, bodyKg)
  return a === null || b === null || a <= 0 ? null : Math.abs(b - a) / a
}

export const sameWeight = (a: Weight | null, b: Weight | null) => a?.value === b?.value && a?.unit === b?.unit
