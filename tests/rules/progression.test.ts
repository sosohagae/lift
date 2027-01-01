import { EXERCISES, slotById } from '@/rules/catalog'
import { type ComebackPhase, confirmedWeight, recommend } from '@/rules/progression'
import type { Effort, Muscle, Weight } from '@/rules/types'
import { entries, type ItemSpec, kg, lb, settingOf } from './helpers'

type Options = {
  step?: Weight | null; phase?: ComebackPhase; effort?: (Effort | null) | (Effort | null)[]; sore?: Muscle[] | null
  hold?: string; painful?: boolean; sets?: number; today?: string
}
const rec = (id: string, specs: ItemSpec[], o: Options = {}) => {
  const slot = slotById(id)
  const history = specs.length ? entries(id, specs) : []
  const efforts = Array.isArray(o.effort) ? o.effort : specs.map(() => o.effort ?? null)
  return recommend({
    slot, exercise: EXERCISES[specs[0]?.as ?? slot.exerciseId], setting: settingOf(slot.exerciseId, o.step), phase: o.phase ?? 'none',
    history: history.map((e, i) => ({ ...e, effort: efforts[i] as Effort | null })), bodyKg: 70, measures: [],
    today: o.today ?? history.at(-1)?.date ?? '2027-02-01', baseSets: o.sets ?? slot.sets, sore: o.sore ?? null, painful: o.painful ?? false, hold: o.hold ?? null,
  })
}
const cap: ItemSpec = { reps: [10, 10, 10] }
const ok: ItemSpec = { ...cap, rir: 2 }
const some: ItemSpec = { reps: [9, 9, 9] }

test.each<[string, ItemSpec[], Options, string, number]>([
  ['첫 기록은 다 채워도 기준만 만든다', [ok], {}, 'hold', 40],
  ['기준이 있고 전부 상한, 여유 2', [some, ok], {}, 'increase', 42.5],
  ['마지막 9회', [some, { reps: [10, 10, 9], rir: 2 }], {}, 'hold', 40],
  ['일정으로 중단한 날은 건너뛴다', [cap, { reps: [10], stop: 'schedule' }, cap], {}, 'increase', 42.5],
  ['여유 미입력 한 번', [some, cap], {}, 'hold', 40],
  ['여유 미입력 두 번 연속', [cap, cap], {}, 'increase', 42.5],
  ['여유 0이었던 날은 성공으로 합치지 않는다', [{ ...cap, rir: 0 }, cap], {}, 'hold', 40],
  ['여유 0', [cap, { ...cap, rir: 0 }], {}, 'hold', 40],
  ['전체가 쉬웠어도 여유 미입력이면 바로 올리지 않는다', [some, cap], { effort: 2 }, 'hold', 40],
  ['힘듦은 증량 규칙을 바꾸지 않는다', [some, ok], { effort: 8 }, 'increase', 42.5],
  ['최대 강도는 여유 2여도 한 번 더 확인', [some, ok], { effort: [null, 9], sore: [] }, 'hold', 40],
  ['최대 강도로 두 번 채운 것만으로는 올리지 않는다', [cap, cap], { effort: 10, sore: [] }, 'hold', 40],
  ['최대 강도라도 여유와 회복을 확인하면 올린다', [ok, ok], { effort: 9, sore: [] }, 'increase', 42.5],
  ['최대 강도에서 회복을 답하지 않으면 유지', [ok, ok], { effort: 9 }, 'hold', 40],
  ['피곤한 부위면 유지', [some, ok], { hold: '피곤' }, 'hold', 40],
  ['통증 뒤에는 기준을 새로 센다', [cap, cap, { reps: [5], stop: 'pain' }, ok], {}, 'hold', 40],
  ['자세가 무너져 멈춤', [cap, { reps: [10, 10], stop: 'form' }], {}, 'manual', 40],
])('벤치: %s', (_, specs, o, action, weight) => {
  expect(rec('bench', specs, o)).toMatchObject({ action, weight: kg(weight), repMin: 8, repMax: 10 })
})

describe('통증', () => {
  const blocked = { action: 'manual', weight: null, alternative: null, stalled: false }
  test('상한 기록 직후라도 무게, 추가 횟수, 제안이 모두 없다', () => {
    for (const r of [rec('bench', [ok, ok], { painful: true }), rec('bench', [ok, { reps: [10, 10], stop: 'pain' }]), rec('bench', [ok, { reps: [], stop: 'pain' }])]) {
      expect(r).toMatchObject(blocked)
      expect(r.repGoals).toBeUndefined()
    }
    expect(rec('bench', [], { painful: true })).toMatchObject(blocked)
  })
  test('복귀보다 먼저다', () => expect(rec('bench', [ok], { painful: true, phase: 'short' })).toMatchObject(blocked))
})

describe('같은 조건의 기록만 비교한다', () => {
  test('친업 3세트 성공이 4세트 날의 증량을 만들지 않는다', () => {
    const light = { reps: [12, 12, 12], rir: 2 as const, weight: lb(70), plan: { sets: 3, mode: 'reduced' as const } }
    expect(rec('assist_chinup', [light, light], { step: lb(5) })).toMatchObject({ action: 'hold', weight: lb(70) })
  })
  test('예전 4세트 기록은 무게만 이어받는다', () => {
    const old = { reps: [10, 10, 10, 10], rir: 2 as const, plan: { baseSets: 4, sets: 4 } }
    expect(rec('bench', [old, old])).toMatchObject({ action: 'hold', weight: kg(40), repMax: 10 })
  })
  test('선택일 성공은 핵심 날의 증량에 쓰지 않는다', () => {
    const b = { reps: [10, 10, 10], rir: 2 as const, weight: kg(50) }
    const c = { reps: [12, 12], rir: 2 as const, weight: kg(50) }
    const slot = slotById('chest_press')
    const history = [...entries('chest_press', [b, b]), ...entries('c_chest_press', [c, c]).map((e) => ({ ...e, date: '2027-02-10' }))]
    const r = recommend({
      slot, exercise: EXERCISES.chest_press, setting: settingOf('chest_press', kg(5)), phase: 'none', history, bodyKg: 70, measures: [],
      today: '2027-02-12', baseSets: 3, sore: null, painful: false, hold: null,
    })
    expect(r).toMatchObject({ action: 'hold', weight: kg(50), repGoals: [11, 10, 10] })
  })
  test('복귀 뒤에는 정상 기록을 새로 센다', () => {
    const back = { reps: [8, 8], plan: { sets: 2, mode: 'comeback' as const } }
    expect(rec('bench', [ok, ok, back, ok]).action).toBe('hold')
    expect(rec('bench', [ok, ok, back, ok, ok]).action).toBe('increase')
  })
})

describe('확인된 무게', () => {
  const of = (...specs: ItemSpec[]) => confirmedWeight(entries('bench', specs), 'total')
  test('한 번만 든 무게는 기준으로 삼지 않는다', () => {
    expect(of({ weights: [kg(50), kg(50), kg(55)], reps: [10, 10, 8] })).toEqual(kg(50))
    expect(rec('bench', [{ weights: [kg(30), kg(35), kg(40)], reps: [10, 10, 10] }])).toMatchObject({ action: 'manual', weight: null })
  })
  test('하한을 못 채운 무게보다 전에 해낸 무게를 쓴다', () =>
    expect(of({ weight: kg(40), reps: [8, 8, 8] }, { weight: kg(45), reps: [5, 5, 4] })).toEqual(kg(40)))
})

describe('횟수 목표', () => {
  const goals = (reps: number[], rir: 0 | 1 | 2 | 4 | null, effort: Effort | null = null) => rec('bench', [{ reps, rir }], { effort }).repGoals
  test('합계로 1회만 더한다', () => {
    expect(goals([10, 9, 8], 2)).toEqual([10, 9, 9])
    expect(goals([9, 9, 9], 1)).toEqual([10, 9, 9])
  })
  test('전체가 쉬웠어도(3) 벤치 여유가 0이면 더하지 않는다', () => expect(goals([9, 9, 9], 0, 3)).toEqual([9, 9, 9]))
  test('여유 미입력은 같은 횟수부터', () => expect(goals([9, 9, 9], null, 2)).toEqual([9, 9, 9]))
  test('이 종목 여유가 4회 이상이면 세트마다, 상한까지만', () => expect(goals([10, 9, 8], 4)).toEqual([10, 10, 9]))
  test('최대 강도 뒤와 하한 미달 뒤에는 더하지 않는다', () => {
    expect(goals([9, 9, 9], 2, 9)).toEqual([9, 9, 9])
    expect(goals([9, 8, 7], 1)).toEqual([9, 8, 7])
  })
  test('올린 날은 하한부터', () => expect(rec('bench', [ok, ok]).repGoals).toEqual([8, 8, 8]))
})

test('하한 미달 2번 연속이면 감량을 제안만 한다', () => {
  expect(rec('bench', [{ reps: [7, 8, 8] }, { reps: [8, 7, 7] }])).toMatchObject({ action: 'hold', weight: kg(40), alternative: { kind: 'decrease', weight: kg(37.5) } })
  expect(rec('bench', [{ reps: [7, 8, 8] }]).alternative).toBeNull()
  const one = { reps: [8, 8, 7] }
  expect(rec('bench', [one, one])).toMatchObject({ action: 'hold', alternative: null })
})
test('감량 폭이 10%를 넘으면 직접 조정', () => {
  const low = { reps: [9], weight: kg(5) }
  expect(rec('db_curl', [low, low]).action).toBe('manual')
})
test('레터럴은 15, 17, 19, 20회로 넓힌 뒤 직접 시험한다', () => {
  const top = (repMax: number) => ({ reps: Array(3).fill(repMax) as number[], rir: 2 as const, weight: kg(8), plan: { repMax } })
  expect(rec('db_lateral', [top(15), top(15)])).toMatchObject({ action: 'hold', weight: kg(8), repMax: 17, repGoals: [16, 15, 15] })
  expect(rec('db_lateral', [top(15), top(17)]).repMax).toBe(19)
  expect(rec('db_lateral', [top(17), top(19)]).repMax).toBe(20)
  expect(rec('db_lateral', [top(19), top(20)])).toMatchObject({ action: 'manual', alternative: { kind: 'bigIncrease', weight: kg(9) } })
})
test('친업은 칸 크기에 따라 횟수나 추 번호를 바꾼다', () => {
  const top = { reps: [12, 12, 12, 12], rir: 2 as const, weight: lb(70) }
  expect(rec('assist_chinup', [top, top], { step: lb(10) })).toMatchObject({ action: 'hold', weight: lb(70), repMin: 8, repMax: 14 })
  expect(rec('assist_chinup', [top, top], { step: lb(5) })).toMatchObject({ action: 'increase', weight: lb(65), previous: lb(70), repMax: 12 })
})
test('한 칸을 모르면 직접 선택하되 지난 무게는 보여준다', () => {
  const top = { reps: [15, 15], rir: 2 as const, weight: kg(33) }
  expect(rec('seated_leg_curl', [top, top])).toMatchObject({ action: 'manual', weight: kg(33) })
})
test('이 종목만 8일 이상 비었으면 올리지 않고 제안한다', () => {
  expect(rec('bench', [ok, ok], { today: '2027-02-11' }).action).toBe('increase')
  expect(rec('bench', [ok, ok], { today: '2027-02-12' })).toMatchObject({ action: 'hold', weight: kg(40), alternative: { kind: 'increase', weight: kg(42.5) } })
})
test('맨몸 종목은 상한을 채우면 기구를 권한다', () => {
  const top = { reps: [20, 20], rir: 2 as const, weight: null }
  expect(rec('d_calf_raise', [top, top])).toMatchObject({ action: 'manual', weight: null })
})

test('정체는 첫 회보다 늘지 않은 3회, 더 편해졌으면 아니다', () => {
  const total = (last: number, rir: 1 | 3 | null = null) => ({ reps: [9, 10, last], rir })
  expect(rec('bench', [total(9), total(8), total(9)])).toMatchObject({ stalled: true, declined: false })
  expect(rec('bench', [total(8), total(9), total(8)])).toMatchObject({ stalled: false, declined: true })
  expect(rec('bench', [total(9, 1), total(8, 1), total(9, 3)]).stalled).toBe(false)
})

test('복귀 무게', () => {
  expect(rec('bench', [cap], { phase: 'short' })).toMatchObject({ action: 'comeback', weight: kg(40), targetRir: [3, 3], repGoals: [8, 8, 8] })
  expect(rec('bench', [cap], { phase: 'long' })).toMatchObject({ action: 'comeback', weight: kg(37.5) })
  expect(rec('ohp', [{ weight: kg(30) }], { phase: 'long' }).weight).toEqual(kg(27.5))
  expect(rec('bench', [cap], { phase: 'long', step: null })).toMatchObject({ action: 'manual', weight: null })
  const back = (reps: number[], weight = kg(37.5)) => ({ reps, weight, plan: { sets: 2, mode: 'comeback' as const } })
  expect(rec('bench', [cap, back([8, 8])], { phase: 'restore' })).toMatchObject({ action: 'restore', weight: kg(37.5) })
  expect(rec('bench', [cap, back([8, 8])], { phase: 'retry' })).toMatchObject({ action: 'retry', weight: kg(37.5) })
  expect(rec('bench', [cap, back([7, 6])], { phase: 'retry' })).toMatchObject({ action: 'retry', weight: kg(35) })
  expect(rec('db_lateral', [{ weight: kg(8) }, back([10, 9], kg(8))], { phase: 'retry' })).toMatchObject({ action: 'manual', weight: null })
})

test('처음 쓰는 자리의 대체 종목은 그 종목의 횟수 범위를 따른다', () => {
  const r = recommend({
    slot: slotById('c_leg_press'), exercise: EXERCISES.leg_extension, setting: settingOf('leg_extension'), phase: 'none',
    history: entries('leg_extension', [{ weight: kg(30) }]), bodyKg: 70, measures: [], today: '2027-02-03', baseSets: 2, sore: null, painful: false, hold: null,
  })
  expect(r).toMatchObject({ weight: kg(30), repMin: 12 })
})

describe('처음 무게', () => {
  test.each<[string, Weight | null]>([
    ['squat', kg(50)], ['bench', kg(40)], ['barbell_row', kg(30)], ['seated_leg_curl', kg(33)], ['db_lateral', kg(8)],
    ['deadlift', kg(50)], ['assist_chinup', lb(70)], ['chest_press', null], ['leg_extension', null], ['ohp', kg(27.5)], ['db_curl', kg(5)],
    ['c_leg_press', null], ['c_cable_row', null],
  ])('%s', (id, weight) => expect(rec(id, [])).toMatchObject({ action: 'baseline', weight }))
  test('60, 60, 65로 하한을 못 채우면 60으로 다시 한다', () =>
    expect(rec('squat', [{ weights: [kg(60), kg(60), kg(65)], reps: [9, 9, 6] }])).toMatchObject({ action: 'retest', weight: kg(60) }))
})
