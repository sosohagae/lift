import type { Exercise, Muscle, RoutineId, Slot, Substitute, Weight } from './types'

const kg = (value: number): Weight => ({ value, unit: 'kg' })
const lb = (value: number): Weight => ({ value, unit: 'lb' })

type Spec = Omit<Exercise, 'id' | 'subs' | 'defaultStep' | 'start' | 'secondary'> &
  Partial<Pick<Exercise, 'defaultStep' | 'start' | 'secondary' | 'subs'>>
const make = (specs: Record<string, Spec>): Record<string, Exercise> =>
  Object.fromEntries(
    Object.entries(specs).map(([id, s]) => [id, { defaultStep: null, start: null, secondary: [], subs: [], ...s, id }]),
  )

const ids = (...list: string[]): Substitute[] => list.map((id) => ({ id }))
const second = (...list: string[]): Substitute[] => list.map((id) => ({ id, secondary: true }))

const quad = { primary: ['quad'] as Muscle[] }
const press = { primary: ['chest'] as Muscle[], secondary: ['triceps', 'frontDelt'] as Muscle[] }
const pull = { primary: ['back'] as Muscle[], secondary: ['biceps'] as Muscle[] }
const shoulder = { primary: ['frontDelt'] as Muscle[], secondary: ['sideDelt', 'triceps'] as Muscle[] }
const side = { primary: ['sideDelt'] as Muscle[] }
const curl = { primary: ['legCurl'] as Muscle[] }
const hinge = { primary: ['hinge'] as Muscle[] }
const calf = { primary: ['calf'] as Muscle[] }
const biceps = { primary: ['biceps'] as Muscle[] }
const triceps = { primary: ['triceps'] as Muscle[] }
const barbell = { load: 'total', defaultStep: kg(2.5) } as const
const dumbbell = { load: 'perHand', defaultStep: kg(1) } as const
const stack = { load: 'stack' } as const
const compound = { kind: 'compound' } as const
const isolation = { kind: 'isolation' } as const

export const EXERCISES: Record<string, Exercise> = make({
  // 루틴에 있거나 있었던 종목
  squat: { name: '스쿼트', ...compound, ...barbell, ...quad, start: kg(50), subs: ids('hack_squat', 'leg_press', 'goblet_squat') },
  bench: { name: '벤치 프레스', ...compound, ...barbell, ...press, start: kg(40), subs: ids('db_bench', 'chest_press', 'smith_bench') },
  lat_pulldown: { name: '랫 풀다운', ...compound, ...stack, ...pull, subs: ids('machine_pulldown', 'assist_chinup') },
  db_lateral: { name: '레터럴 레이즈', ...isolation, ...dumbbell, ...side, start: kg(8), subs: ids('cable_lateral', 'machine_lateral') },
  incline_db: { name: '인클라인 덤벨 프레스', ...compound, ...dumbbell, ...press, subs: ids('incline_machine', 'smith_incline') },
  seated_leg_curl: { name: '시티드 레그 컬', ...isolation, ...stack, ...curl, start: kg(33), subs: [...ids('lying_leg_curl', 'standing_leg_curl'), ...second('db_rdl')] },
  db_curl: { name: '덤벨 컬', ...isolation, ...dumbbell, ...biceps, start: kg(5), subs: ids('cable_curl', 'machine_curl') },
  pushdown: { name: '트라이셉스 푸시다운', ...isolation, ...stack, ...triceps, subs: ids('machine_extension', 'db_overhead_extension') },
  deadlift: { name: '컨벤셔널 데드리프트', ...compound, ...barbell, ...hinge, start: kg(50), subs: ids('rdl', 'db_rdl', 'smith_rdl') },
  rdl: { name: '루마니안 데드리프트', ...compound, ...barbell, ...hinge, start: kg(40), subs: ids('db_rdl', 'smith_rdl') },
  leg_press: { name: '레그 프레스', ...compound, ...stack, ...quad, subs: ids('leg_extension', 'hack_squat', 'bulgarian') },
  chest_press: { name: '체스트 프레스 머신', ...compound, ...stack, ...press, subs: ids('db_bench', 'smith_bench', 'pushup') },
  assist_chinup: { name: '어시스트 친업', ...compound, load: 'assist', ...pull, start: lb(70), subs: ids('lat_pulldown', 'machine_pulldown') },
  barbell_row: { name: '바벨 로우', ...compound, ...barbell, ...pull, start: kg(30), subs: ids('cable_row', 'machine_row', 'one_arm_row') },
  cable_row: { name: '시티드 케이블 로우', ...compound, ...stack, ...pull, subs: ids('machine_row', 'one_arm_row', 'barbell_row') },
  ohp: { name: '오버헤드 프레스', ...compound, ...barbell, ...shoulder, start: kg(27.5), subs: ids('db_shoulder_press', 'machine_shoulder_press') },
  leg_extension: { name: '레그 익스텐션', ...isolation, ...stack, ...quad, subs: [...ids('other_leg_extension'), ...second('leg_press', 'bulgarian')] },
  cable_lateral: { name: '케이블 레터럴 레이즈', ...isolation, ...stack, ...side, oneSided: true, subs: ids('db_lateral', 'machine_lateral') },
  calf_raise: { name: '스탠딩 카프 레이즈', ...isolation, load: 'bodyweight', ...calf, subs: ids('calf_machine', 'smith_calf') },
  // 대체 종목
  hack_squat: { name: '핵 스쿼트', ...compound, ...stack, ...quad },
  goblet_squat: { name: '고블릿 스쿼트', ...compound, load: 'total', defaultStep: kg(2), ...quad },
  db_bench: { name: '덤벨 벤치 프레스', ...compound, ...dumbbell, ...press },
  smith_bench: { name: '스미스 벤치 프레스', ...compound, ...barbell, ...press },
  machine_pulldown: { name: '머신 풀다운', ...compound, ...stack, ...pull },
  machine_lateral: { name: '머신 레터럴 레이즈', ...isolation, ...stack, ...side },
  incline_machine: { name: '인클라인 프레스 머신', ...compound, ...stack, ...press },
  smith_incline: { name: '스미스 인클라인 프레스', ...compound, ...barbell, ...press },
  lying_leg_curl: { name: '라잉 레그 컬', ...isolation, ...stack, ...curl },
  standing_leg_curl: { name: '스탠딩 레그 컬', ...isolation, ...stack, ...curl, oneSided: true },
  db_rdl: { name: '덤벨 루마니안 데드리프트', ...compound, ...dumbbell, ...hinge },
  smith_rdl: { name: '스미스 루마니안 데드리프트', ...compound, ...barbell, ...hinge },
  cable_curl: { name: '케이블 컬', ...isolation, ...stack, ...biceps },
  machine_curl: { name: '머신 컬', ...isolation, ...stack, ...biceps },
  machine_extension: { name: '머신 익스텐션', ...isolation, ...stack, ...triceps },
  db_overhead_extension: { name: '덤벨 오버헤드 익스텐션', ...isolation, load: 'total', defaultStep: kg(1), ...triceps },
  bulgarian: { name: '불가리안 스플릿 스쿼트', ...compound, load: 'bodyweight', ...quad, oneSided: true },
  pushup: { name: '푸시업', ...compound, load: 'bodyweight', ...press },
  machine_row: { name: '머신 로우', ...compound, ...stack, ...pull },
  one_arm_row: { name: '원암 덤벨 로우', ...compound, ...dumbbell, ...pull, oneSided: true },
  db_shoulder_press: { name: '덤벨 숄더 프레스', ...compound, ...dumbbell, ...shoulder },
  machine_shoulder_press: { name: '숄더 프레스 머신', ...compound, ...stack, ...shoulder },
  calf_machine: { name: '카프 레이즈 머신', ...isolation, ...stack, ...calf },
  smith_calf: { name: '스미스 카프 레이즈', ...isolation, ...barbell, ...calf },
  other_leg_extension: { name: '다른 레그 익스텐션 머신', ...isolation, ...stack, ...quad },
})

const slot = (exerciseId: string, sets: number, repMin: number, repMax: number, restSec: number, extra: Partial<Slot> = {}): Slot =>
  ({ id: exerciseId, exerciseId, sets, repMin, repMax, restSec, warmup: false, ...extra })
const warm = { warmup: true }

/** 선택일의 자리는 핵심 루틴의 같은 종목과 기준 기록이 섞이지 않게 ID를 따로 둔다. */
export const ROUTINES: Record<RoutineId, Slot[]> = {
  A: [
    slot('squat', 3, 8, 10, 150, warm),
    slot('bench', 3, 8, 10, 150, warm),
    slot('barbell_row', 3, 10, 12, 120),
    slot('seated_leg_curl', 2, 12, 15, 90),
    slot('db_lateral', 3, 12, 15, 90),
  ],
  B: [
    slot('deadlift', 2, 5, 8, 150, warm),
    slot('assist_chinup', 4, 8, 12, 120),
    slot('chest_press', 3, 8, 12, 120),
    slot('leg_extension', 2, 12, 15, 90),
    slot('ohp', 2, 8, 10, 120, warm),
    slot('db_curl', 1, 10, 15, 90),
  ],
  C: [
    slot('leg_press', 2, 10, 12, 120, { id: 'c_leg_press', warmup: true }),
    slot('chest_press', 2, 8, 12, 120, { id: 'c_chest_press' }),
    slot('cable_row', 2, 10, 12, 120, { id: 'c_cable_row' }),
    slot('db_lateral', 2, 12, 15, 90, { id: 'c_db_lateral' }),
  ],
  D: [
    slot('leg_press', 2, 10, 12, 120, { id: 'd_leg_press', warmup: true }),
    slot('seated_leg_curl', 2, 12, 15, 90, { id: 'd_seated_leg_curl' }),
    slot('calf_raise', 2, 12, 20, 90, { id: 'd_calf_raise' }),
  ],
}
export const ROUTINE_IDS = ['A', 'B', 'C', 'D'] as const
export const isCore = (r: RoutineId) => r === 'A' || r === 'B'
const SLOTS = Object.values(ROUTINES).flat()
/** 루틴에서 뺀 종목. 예전 기록을 열 때 필요하다. */
const RETIRED = [
  slot('rdl', 3, 8, 10, 150, warm), slot('cable_row', 3, 10, 12, 90), slot('incline_db', 3, 10, 12, 90), slot('leg_press', 3, 10, 12, 120, warm),
  slot('lat_pulldown', 3, 10, 12, 90), slot('pushdown', 2, 10, 15, 90), slot('cable_lateral', 3, 12, 15, 90),
]
export const slotById = (id: string): Slot => [...SLOTS, ...RETIRED].find((s) => s.id === id)!

export const MUSCLE_NAMES: Record<Muscle, string> = {
  chest: '가슴', back: '등', quad: '앞허벅지', legCurl: '뒤허벅지(컬)', hinge: '뒤허벅지(데드)', frontDelt: '앞어깨', sideDelt: '옆어깨',
  biceps: '이두', triceps: '삼두', calf: '종아리',
}

/** 간접은 세트 수 그대로다. 합칠 때만 0.5로 센다. */
export type MuscleSets = Record<Muscle, { direct: number; indirect: number }>
export const weighted = ({ direct, indirect }: { direct: number; indirect: number }) => direct + indirect / 2

export function muscleSets(list: { exerciseId: string; sets: number }[]): MuscleSets {
  const total = Object.fromEntries(Object.keys(MUSCLE_NAMES).map((m) => [m, { direct: 0, indirect: 0 }])) as MuscleSets
  for (const { exerciseId, sets } of list) {
    for (const m of EXERCISES[exerciseId].primary) total[m].direct += sets
    for (const m of EXERCISES[exerciseId].secondary) total[m].indirect += sets
  }
  return total
}

export const substitutesFor = (exerciseId: string, excluded: string[]) =>
  EXERCISES[exerciseId].subs
    .filter((s) => !excluded.includes(s.id))
    .map((s) => ({ id: s.id, secondary: s.secondary ?? false }))
