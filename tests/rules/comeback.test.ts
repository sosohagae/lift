import { addDays } from '@/rules/body'
import { comebackPhase } from '@/rules/comeback'
import { buildToday } from '@/rules/session'
import type { Effort, Muscle } from '@/rules/types'
import { full, input, type ItemSpec, kg } from './helpers'

const back = (bench: ItemSpec) => ({ bench: { plan: { sets: 2, mode: 'comeback' as const }, ...bench } })

test.each([[7, 'none'], [8, 'short'], [20, 'short'], [21, 'long']])('%i일 공백은 %s', (gap, phase) =>
  expect(comebackPhase('bench', '', [full('A', '2027-02-01')], addDays('2027-02-01', gap))).toBe(phase))

test('전체 공백은 15일이어도 24일 쉰 종목은 긴 복귀, 15일 쉰 종목은 짧은 복귀', () => {
  const list = [full('A', '2026-12-06'), full('B', '2026-12-15')]
  expect(comebackPhase('squat', '', list, '2026-12-30')).toBe('long')
  expect(comebackPhase('deadlift', '', list, '2026-12-30')).toBe('short')
})
test('12일 쉬고 A, 3일 뒤 B도 복귀', () => {
  const list = [full('A', '2027-01-29'), full('B', '2027-02-01'), full('A', '2027-02-13')]
  expect(comebackPhase('deadlift', '', list, '2027-02-16')).toBe('short')
})
test('복귀 결과와 회복 답변이 모두 괜찮아야 원래 세트로 돌아간다', () => {
  const phase = (bench: ItemSpec, sore: Muscle[] | null = [], effort: Effort | null = null) =>
    comebackPhase('bench', '', [full('A', '2027-01-01'), full('A', '2027-01-13', back(bench), { effort })], '2027-01-16', undefined, sore)
  expect(phase({ reps: [8, 8] })).toBe('restore')
  expect(phase({ reps: [8, 8] }, null)).toBe('retry')
  expect(phase({ reps: [8, 8] }, ['chest'])).toBe('retry')
  expect(phase({ reps: [8, 8] }, ['quad'])).toBe('restore')
  expect(phase({ reps: [8, 7] })).toBe('retry')
  expect([phase({ reps: [8, 8], rir: 3 }), phase({ reps: [8, 8], rir: 2 })]).toEqual(['restore', 'retry'])
  expect([phase({ reps: [8, 8] }, [], 6), phase({ reps: [8, 8] }, [], 7)]).toEqual(['restore', 'retry'])
})
test('계획보다 더 한 세트는 복귀 판정에 넣지 않는다', () => {
  const list = [full('A', '2027-01-01'), full('A', '2027-01-13', back({ reps: [8, 8, 5] }))]
  expect(comebackPhase('bench', '', list, '2027-01-16', undefined, [])).toBe('restore')
})
test('복귀 날 일정 때문에 멈췄으면 복귀가 남는다', () => {
  const list = [full('A', '2027-01-01'), full('A', '2027-01-13', { bench: { reps: [8], stop: 'schedule' } })]
  expect(comebackPhase('bench', '', list, '2027-01-16')).toBe('short')
})
test('B만 계속해 A 종목이 21일 비면 A 종목만 긴 복귀', () => {
  const list = [full('A', '2027-01-01'), ...[4, 8, 12, 16, 20].map((d) => full('B', addDays('2027-01-01', d)))]
  expect(comebackPhase('bench', '', list, '2027-01-22')).toBe('long')
  expect(comebackPhase('deadlift', '', list, '2027-01-22')).toBe('none')
})
test('긴 복귀는 무게와 세트를 줄이고, 횟수는 하한부터 한다', () => {
  const workouts = [full('A', '2027-01-01', { squat: { weight: kg(50) }, db_lateral: { weight: kg(8) } })]
  const plan = buildToday(input({ workouts, today: '2027-01-25', routine: 'A' }))
  const of = (id: string) => plan.items.find((i) => i.exerciseId === id)!.plan
  expect(of('bench')).toMatchObject({ weight: kg(37.5), sets: 2, mode: 'comeback', repGoals: [8, 8] })
  expect(of('squat').weight).toEqual(kg(45))
  // 8kg에서 7kg은 12.5%라 자동으로 바꾸지 않는다.
  expect(of('db_lateral')).toMatchObject({ weight: null, pick: true })
})
test('복귀를 마쳤어도 세트를 줄인 날이면 복귀로 남는다', () => {
  const workouts = [full('A', '2027-01-01'), full('A', '2027-01-13', back({ reps: [8, 8] }))]
  const bench = (volume?: 'cut') => buildToday(input({ workouts, today: '2027-01-16', routine: 'A', sore: [], volume })).items[1].plan
  expect(bench()).toMatchObject({ sets: 3, mode: 'normal' })
  expect(bench('cut')).toMatchObject({ sets: 2, mode: 'comeback' })
})
