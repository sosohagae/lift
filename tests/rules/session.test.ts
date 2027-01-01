import { addDays } from '@/rules/body'
import { effortOf } from '@/rules/effort'
import { activeMinutes, buildToday, grossKcal, nextSet, planItem, timeCheck } from '@/rules/session'
import { slotById } from '@/rules/catalog'
import type { Effort, Muscle, RoutineId } from '@/rules/types'
import { at, full, input, item, type ItemSpec, kg, measure, workout } from './helpers'

type Plan = ReturnType<typeof buildToday>
const total = (p: Plan) => p.items.reduce((n, i) => n + i.plan.sets, 0)
const bench = (p: Plan) => p.items.find((i) => i.exerciseId === 'bench')!
/** 월요일 2027-02-01부터 며칠 뒤인지로 적는다 */
const week = (...list: [RoutineId, number][]) => list.map(([r, d]) => full(r, addDays('2027-02-01', d)))
const day = (d: number) => addDays('2027-02-01', d)

test.each([[45, 180], [53, 220], [60, 250]])('70kg %i분은 %i kcal', (min, kcal) => expect(grossKcal(70, min)).toBe(kcal))
test('체중이나 시간이 없으면 칼로리도 없다', () => {
  expect(grossKcal(null, 53)).toBeNull()
  expect(grossKcal(70, null)).toBeNull()
})
test('첫 실행은 평소 분량의 A', () => {
  const p = buildToday(input({ today: '2027-01-04', measures: [measure('weight', '2027-01-04', 70)] }))
  expect(p).toMatchObject({ routine: 'A', estimatedMin: 54, notice: null, gapDays: null, kcal: 220 })
  expect(total(p)).toBe(14)
  expect(p.items[0].plan).toMatchObject({ weight: kg(50), mode: 'normal' })
})

describe('어떤 루틴을 할지', () => {
  const next = (list: [RoutineId, number][], d: number, extra = {}) => buildToday(input({ workouts: week(...list), today: day(d), ...extra }))
  test('마지막 핵심의 반대편, 직접 선택 우선', () => {
    expect(next([['A', 0]], 3).routine).toBe('B')
    expect(next([['A', 0]], 3, { routine: 'A' }).routine).toBe('A')
  })
  test('이번 주 A와 B를 마치면 C, 그다음 D', () => {
    expect(next([['A', 0], ['B', 2]], 4)).toMatchObject({ routine: 'C', notice: 'intro' })
    expect(next([['A', 0], ['B', 2], ['C', 4]], 5).routine).toBe('D')
  })
  test('월수금을 두 주 이어도 다음 월요일은 줄이지 않은 A', () => {
    const p = next([['A', 0], ['B', 2], ['C', 4], ['A', 7], ['B', 9], ['C', 11]], 14)
    expect(p).toMatchObject({ routine: 'A', notice: null })
    expect(total(p)).toBe(14)
  })
  test('C를 해도 A와 B의 순서는 그대로다', () => expect(next([['B', 0], ['A', 2], ['C', 4]], 7).routine).toBe('B'))
  test('복귀한 주에는 선택일을 권하지 않는다', () => {
    const workouts = [full('A', day(0), { bench: { plan: { sets: 2, mode: 'comeback' } } }), full('B', day(2))]
    expect(buildToday(input({ workouts, today: day(4) })).routine).toBe('A')
  })
})

describe('선택일', () => {
  const c = (done: boolean) => full('C', day(4), Object.fromEntries(['c_leg_press', 'c_chest_press', 'c_cable_row', 'c_db_lateral'].map((id) =>
    [id, { plan: done ? {} : { sets: 1, mode: 'reduced' as const } }])))
  const sets = (workouts: ReturnType<typeof week>, d: number, extra = {}) => total(buildToday(input({ workouts, today: day(d), routine: 'C', ...extra })))
  const base = week(['A', 0], ['B', 2])
  test('처음에는 1세트씩, 다음 A와 B를 마치면 2세트씩', () => {
    expect(sets(base, 4)).toBe(4)
    expect(sets(base, 4, { volume: 'full' })).toBe(8)
    expect(sets([...base, c(false), ...week(['A', 7])], 9)).toBe(4)
    expect(sets([...base, c(false), ...week(['A', 7], ['B', 9])], 11)).toBe(8)
    const weak = full('B', day(9), { ohp: { reps: [8, 6] } })
    expect(sets([...base, c(false), ...week(['A', 7]), weak], 11)).toBe(4)
    expect(sets([...base, c(true), ...week(['A', 7]), weak], 11)).toBe(8)
  })
  test('B에서 확인한 무게로 시작한다', () => {
    const workouts = [full('A', day(0)), full('B', day(2), { chest_press: { weight: kg(55) } })]
    const p = buildToday(input({ workouts, today: day(4) }))
    expect(p.items.find((i) => i.exerciseId === 'chest_press')!.plan.weight).toEqual(kg(55))
  })
  test('C를 한 주의 D에서는 레그 프레스를 뺀다', () => {
    const ids = (w: ReturnType<typeof week>) => buildToday(input({ workouts: w, today: day(5), routine: 'D' })).items.map((i) => i.exerciseId)
    expect(ids(base)).toEqual(['leg_press', 'seated_leg_curl', 'calf_raise'])
    expect(ids([...base, c(true)])).toEqual(['seated_leg_curl', 'calf_raise'])
  })
  test('피곤한 부위는 빼고, 핵심 날에는 남긴다', () => {
    const ids = (routine: RoutineId) => buildToday(input({ workouts: base, today: day(4), routine, sore: ['chest'] })).items.map((i) => i.exerciseId)
    expect(ids('C')).toEqual(['leg_press', 'cable_row', 'db_lateral'])
    expect(ids('A')).toContain('bench')
  })
  test('늘린 세트는 선택일에 적용하지 않는다', () => {
    const setChanges = [{ id: 'c', exerciseId: 'chest_press', muscle: 'chest' as const, acceptedOn: '2027-01-01' }]
    const p = (routine: RoutineId) => buildToday(input({ workouts: base, today: day(4), routine, setChanges, volume: 'full' })).items.find((i) => i.exerciseId === 'chest_press')!.plan.sets
    expect([p('B'), p('C')]).toEqual([4, 2])
  })
})

const old = [full('A', '2026-12-20'), full('B', '2026-12-24'), full('A', '2026-12-27'), full('B', '2026-12-30')]
test('쉰 이유가 겹쳐도 1세트만 줄인다', () => {
  const p = buildToday(input({ workouts: [full('A', '2027-01-01')], today: '2027-01-10', routine: 'A', volume: 'cut' }))
  expect(p.notice).toBe('comeback')
  expect(bench(p).plan).toMatchObject({ sets: 2, baseSets: 3, mode: 'comeback' })
})

describe('아파서 쉬었다고 표시', () => {
  const top = { bench: { reps: [10, 10, 10], rir: 2 as const } }
  const workouts = [...old, full('A', '2027-01-02', top)]
  const p = (w = workouts, routine: RoutineId = 'A') => buildToday(input({ workouts: w, today: '2027-01-12', routine, painFrom: '2027-01-12' }))
  test('상한을 채운 직후에도 무게, 횟수 목표, 제안이 없다', () => {
    for (const i of p().items) {
      expect(i.rec).toMatchObject({ action: 'manual', alternative: null })
      expect(i.plan).toMatchObject({ weight: null, pick: true })
      expect(i.plan.repGoals).toBeUndefined()
    }
    expect(p().painful).toBe(true)
  })
  test('A를 다시 해도 아직 안 한 B는 직접 고른다', () => {
    const again = (routine: RoutineId) => buildToday(input({ workouts: [...workouts, full('A', '2027-01-12')], today: '2027-01-15', routine, painFrom: '2027-01-12' }))
    expect(again('B').items.every((i) => i.plan.pick)).toBe(true)
    expect(again('A').painful).toBe(false)
  })
})

test('지난 기록을 고치면 추천도 바뀐다', () => {
  const list = [...old, full('A', '2027-01-02', { bench: { reps: [10, 10, 10], rir: 2 } })]
  const now = () => bench(buildToday(input({ workouts: list, today: '2027-01-05', routine: 'A' }))).rec.action
  expect(now()).toBe('increase')
  list.at(-1)!.items.find((i) => i.exerciseId === 'bench')!.sets[2].reps = 9
  expect(now()).toBe('hold')
})

describe('지난 운동이 최대 강도였을 때', () => {
  const after = (effort: Effort, days: number, sore: Muscle[] | null, volume?: 'full') =>
    buildToday(input({ workouts: [...old, full('A', '2027-01-03', {}, { effort })], today: addDays('2027-01-03', days), sore, volume }))
  test('3일 안이고 아직 피곤한 부위만 1세트 줄인다', () => {
    expect(after(9, 3, null)).toMatchObject({ routine: 'B', notice: 'worn' })
    expect(total(after(9, 3, null))).toBe(14)
    const p = after(9, 3, ['chest'])
    expect(p.items.filter((i) => i.plan.sets < i.plan.baseSets).map((i) => i.exerciseId)).toEqual(['chest_press'])
    expect(p.items.find((i) => i.exerciseId === 'chest_press')!.rec.targetRir).toEqual([3, 3])
    expect([after(9, 3, []).notice, after(9, 4, ['chest']).notice, after(8, 3, ['chest']).notice]).toEqual([null, null, null])
    expect(total(after(9, 3, ['chest'], 'full'))).toBe(14)
  })
})
test('세 종목 이상 횟수가 줄고 피곤하면 선택일 대신 핵심을 권한다', () => {
  const reps = (n: number): Record<string, ItemSpec> => ({ squat: { reps: [n, 9, 9] }, bench: { reps: [n, 9, 9] }, barbell_row: { reps: [n + 2, 11, 11] } })
  const workouts = [full('A', day(-7), reps(9)), full('B', day(-4)), full('A', day(0), reps(8)), full('B', day(2))]
  const p = (sore: Muscle[]) => buildToday(input({ workouts, today: day(4), sore }))
  expect(p(['quad'])).toMatchObject({ routine: 'A', notice: 'overload' })
  expect(p([]).routine).toBe('C')
})

describe('예상 시간', () => {
  test.each([['A', 54], ['B', 54], ['C', 31], ['D', 24]] as const)('루틴 %s %i분', (routine, min) =>
    expect(buildToday(input({ today: '2027-01-04', routine, volume: 'full' })).estimatedMin).toBe(min))
  test('휴식 시간을 바꾸면 바뀐다', () => {
    const settings = { squat: { step: kg(2.5), equipment: '', restSec: 210, start: null } }
    expect(buildToday(input({ today: '2027-01-04', settings })).estimatedMin).toBe(56)
  })
  test('계획대로 마친 기록 3번의 중앙값만 쓴다', () => {
    const run = (d: number, min: number, specs = {}) => {
      const w = full('A', day(d), specs)
      for (const i of w.items.slice(0, 2)) i.sets.unshift({ ...i.sets[0], id: `${i.slotId}w`, warmup: true })
      return { ...w, startedAt: at(day(d)) + 2000 - min * 60_000 }
    }
    const min = (list: ReturnType<typeof run>[]) => buildToday(input({ workouts: list, today: day(8), routine: 'A' })).estimatedMin
    expect(min([run(0, 48), run(3, 50), run(6, 52)])).toBe(50)
    expect(min([run(0, 48), run(3, 50), run(6, 30, { bench: { reps: [8], stop: 'schedule' } })])).toBe(54)
    expect(min([run(0, 48), run(3, 50), run(6, 30, { bench: { as: 'db_bench' } })])).toBe(54)
  })
})

describe('60분 안에 끝내기', () => {
  const going = (routine: RoutineId, left: string[]) => {
    const w = full(routine, '2027-01-04')
    for (const i of w.items) if (left.includes(i.slotId)) i.sets = []
    return { ...w, endedAt: null }
  }
  const check = (w: ReturnType<typeof going>, min: number) => timeCheck(w, w.startedAt + min * 60_000)
  test('45분부터 세고, 넘길 것 같으면 정한 순서로 1세트씩 뺀다', () => {
    const w = going('B', ['ohp', 'db_curl'])
    expect(check(w, 44)).toBeNull()
    expect(check(w, 46)).toMatchObject({ kind: 'trim', slotId: 'db_curl' })
    w.items.find((i) => i.slotId === 'db_curl')!.extraSets = -1
    expect(check(w, 50)).toMatchObject({ slotId: 'ohp' })
    expect(nextSet(w)!.slotId).toBe('ohp')
    expect(check(going('A', ['db_lateral', 'seated_leg_curl']), 46)).toMatchObject({ slotId: 'db_lateral' })
  })
  test('60분이면 끝내고, 다 했으면 알리지 않는다', () => {
    expect(check(going('B', ['db_curl']), 60)).toEqual({ kind: 'end' })
    expect(check(going('B', ['db_curl']), 46)).toBeNull()
    expect(check(going('B', []), 61)).toBeNull()
  })
})

test('예전 루틴의 기록과 하던 운동도 이어진다', () => {
  const now = workout('A', '2027-01-04', ['squat', 'cable_row', 'incline_db'].map((id) => item(id, '2027-01-04', { plan: { sets: 3, baseSets: 4 } })), { endedAt: null })
  now.items[2].sets = []
  expect(nextSet(now)).toEqual({ slotId: 'incline_db', warmup: false })
  const done = workout('B', '2027-01-04', ['deadlift', 'leg_press', 'chest_press'].map((id) => item(id, '2027-01-04', { weight: kg(60), plan: { baseSets: 3, sets: 3 } })))
  const p = buildToday(input({ workouts: [done], today: '2027-01-06', routine: 'B' }))
  expect(p.items[0].plan).toMatchObject({ weight: kg(60), sets: 2 })
  expect(planItem({ ...input({ workouts: [done], today: '2027-01-06' }), slot: slotById('incline_db'), exerciseId: 'incline_machine' }).plan.sets).toBe(3)
})
test('한 종목을 끝낸 뒤 다음 종목으로 넘어간다', () => {
  const row = item('cable_row', '2027-01-04', { reps: [10, 10] })
  const ohp = item('ohp', '2027-01-04', { reps: [] })
  const w = workout('A', '2027-01-04', [row, ohp])
  expect(nextSet(w)!.slotId).toBe('cable_row')
  row.sets.push({ ...row.sets[0], id: 'x' })
  expect(nextSet(w)!.slotId).toBe('ohp')
})
test('준비 세트가 먼저, 멈춘 종목은 건너뛴다', () => {
  const squat = { ...item('squat', '2027-01-04', { reps: [] }), warmups: 1 }
  const w = workout('A', '2027-01-04', [squat, item('bench', '2027-01-04', { reps: [8] })])
  expect(nextSet(w)).toEqual({ slotId: 'squat', warmup: true })
  squat.stop = 'equipment'
  expect(nextSet(w)).toEqual({ slotId: 'bench', warmup: false })
})
test('일시정지는 시간에서 뺀다', () => {
  const w = workout('A', '2027-01-04', [item('bench', '2027-01-04', { reps: [8] })], {
    pauses: [{ from: at('2027-01-04', '18:10'), to: at('2027-01-04', '18:20') }],
  })
  expect(activeMinutes(w)).toBe(50)
})
test('예전 좋음/힘듦 기록은 숫자로 읽는다', () =>
  expect([effortOf({ recovery: 'good' }), effortOf({ recovery: 'poor' }), effortOf({}), effortOf({ effort: 3, recovery: 'poor' })]).toEqual([5, 8, null, 3]))
