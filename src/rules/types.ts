/** A와 B는 번갈아 하는 핵심, C와 D는 여건이 될 때 더하는 선택일 */
export type RoutineId = 'A' | 'B' | 'C' | 'D'
/** legCurl은 무릎 굽히기, hinge는 엉덩이 펴기(데드리프트 계열) */
export type Muscle = 'chest' | 'quad' | 'back' | 'legCurl' | 'hinge' | 'frontDelt' | 'sideDelt' | 'biceps' | 'triceps' | 'calf'
export type Weight = { value: number; unit: 'kg' | 'lb' }

export type Exercise = {
  id: string
  name: string
  kind: 'compound' | 'isolation'
  load: 'total' | 'perHand' | 'stack' | 'assist' | 'bodyweight'
  primary: Muscle[]
  /** 간접 세트는 0.5로 센다 */
  secondary: Muscle[]
  defaultStep: Weight | null
  start: Weight | null
  oneSided?: boolean
  subs: Substitute[]
}
/** secondary: 차선 후보. 자극이 달라질 수 있다 */
export type Substitute = { id: string; secondary?: boolean }

export type Slot = {
  id: string
  exerciseId: string
  sets: number
  repMin: number
  repMax: number
  restSec: number
  warmup: boolean
}

export type StopReason = 'schedule' | 'equipment' | 'pain' | 'form' | 'condition'
/** 4는 "4회 이상" */
export type Rir = 0 | 1 | 2 | 3 | 4
export type SetRecord = {
  id: string
  warmup: boolean
  weight: Weight | null
  reps: number
  rir: Rir | null
  at: number
}
export type ItemPlan = {
  weight: Weight | null
  baseSets: number
  sets: number
  repMin: number
  repMax: number
  mode: 'normal' | 'reduced' | 'comeback'
  /** 세트별 목표 횟수. 없으면 지난번 횟수나 하한에서 시작한다 */
  repGoals?: number[]
  /** 무게를 미리 채우지 않고 직접 고르게 한다 */
  pick?: boolean
}
export type WorkoutItem = {
  slotId: string
  exerciseId: string
  equipment: string
  plan: ItemPlan
  sets: SetRecord[]
  stop: StopReason | null
  /** 오늘 할 준비 세트 수 */
  warmups: number
  /** 계획보다 더 하기로 한 본세트. 시간이 모자라 빼면 음수. 추천 판정에는 쓰지 않는다 */
  extraSets: number
}

export type Synced = { id: string; rev: number; dirtySince: number | null; deletedAt: number | null }
export type Effort = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10
export type Workout = Synced & {
  routine: RoutineId
  startedAt: number
  endedAt: number | null
  localDate: string
  bodyWeightKg: number | null
  pauses: { from: number; to: number | null }[]
  /** 운동 전체가 얼마나 힘들었는지. 고르지 않으면 null */
  effort?: Effort | null
  /** 시작할 때 아직 피곤하다고 고른 부위. 빈 목록은 괜찮음, null은 답하지 않음 */
  sore?: Muscle[] | null
  /** 강도를 도입하기 전 기록에만 있다 */
  recovery?: 'good' | 'poor' | null
  items: WorkoutItem[]
}
export type Measure = Synced & {
  kind: 'weight' | 'muscle'
  kg: number
  date: string
  at: number
  /** 정해진 조건에서 잰 값 */
  standard: boolean
  device: string
}
export type ExerciseSetting = {
  step: Weight | null
  equipment: string
  restSec: number | null
  start: Weight | null
}
export type SetChange = { id: string; exerciseId: string; muscle: Muscle; acceptedOn: string }
