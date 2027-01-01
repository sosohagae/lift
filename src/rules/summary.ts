import { addDays } from './body'
import { type MuscleSets, muscleSets, ROUTINE_IDS } from './catalog'
import { finished, workingSets } from './progression'
import { activeMinutes } from './session'
import type { RoutineId, Workout } from './types'

export type Period = 'week' | 'month' | 'year'

export function periodRange(kind: Period, date: string): { from: string; to: string } {
  if (kind === 'year') return { from: `${date.slice(0, 4)}-01-01`, to: `${date.slice(0, 4)}-12-31` }
  if (kind === 'week') {
    const from = addDays(date, -new Date(`${date}T00:00:00Z`).getUTCDay())
    return { from, to: addDays(from, 6) }
  }
  const from = `${date.slice(0, 7)}-01`
  return { from, to: addDays(`${addDays(from, 31).slice(0, 7)}-01`, -1) }
}

export const within = (workouts: Workout[], from: string, to: string) =>
  finished(workouts).filter((w) => w.localDate >= from && w.localDate <= to)

export function summarize(workouts: Workout[], from: string, to: string): { counts: Record<RoutineId, number>; total: number; minutes: number; muscles: MuscleSets } {
  const list = within(workouts, from, to)
  const count = (r: RoutineId) => list.filter((w) => w.routine === r).length
  return {
    counts: { A: count('A'), B: count('B'), C: count('C'), D: count('D') },
    total: list.length,
    minutes: Math.round(list.reduce((n, w) => n + (activeMinutes(w) ?? 0), 0)),
    muscles: muscleSets(list.flatMap((w) => w.items.map((i) => ({ exerciseId: i.exerciseId, sets: workingSets(i).length })))),
  }
}

/** 날짜마다 그날 한 루틴 */
export function dayMarks(workouts: Workout[]): Record<string, RoutineId[]> {
  const done = finished(workouts)
  return Object.fromEntries(done.map(({ localDate }) =>
    [localDate, ROUTINE_IDS.filter((r) => done.some((w) => w.localDate === localDate && w.routine === r))]))
}
