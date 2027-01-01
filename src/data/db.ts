import Dexie, { type Table } from 'dexie'
import type { ExerciseSetting, Measure, SetChange, Synced, Workout } from '@/rules/types'

export type AppSettings = Synced & {
  id: 'app'
  onboardedOn: string | null
  painBreakFrom: string | null
  exercises: Record<string, ExerciseSetting>
  setChanges: SetChange[]
}
export type Meta = { key: string; value: unknown }

class WorkoutDb extends Dexie {
  workouts!: Table<Workout, string>
  measures!: Table<Measure, string>
  settings!: Table<AppSettings, string>
  meta!: Table<Meta, string>
  constructor() {
    super('workout')
    this.version(1).stores({
      workouts: 'id, localDate, dirtySince',
      measures: 'id, date, dirtySince',
      settings: 'id, dirtySince',
      meta: 'key',
    })
  }
}
export const db = new WorkoutDb()
