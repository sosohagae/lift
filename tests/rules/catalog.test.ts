import { EXERCISES, muscleSets, ROUTINES, slotById, substitutesFor, weighted } from '@/rules/catalog'
import type { Muscle, RoutineId } from '@/rules/types'

test('A와 B는 14세트, C는 8세트, D는 6세트', () => {
  const sum = (r: RoutineId) => ROUTINES[r].reduce((n, s) => n + s.sets, 0)
  expect([sum('A'), sum('B'), sum('C'), sum('D')]).toEqual([14, 14, 8, 6])
})
test.each<[string, RoutineId[], Partial<Record<Muscle, number>>]>([
  ['주 2회', ['A', 'B'], { chest: 6, quad: 5, back: 7, sideDelt: 4, biceps: 4.5, triceps: 4, legCurl: 2, hinge: 2 }],
  ['주 3회', ['A', 'B', 'C'], { chest: 8, quad: 7, back: 9, sideDelt: 6, biceps: 5.5, triceps: 5, legCurl: 2, hinge: 2 }],
])('%s 부위별 세트가 검증 문서의 표와 같다', (_, routines, expected) => {
  const sets = muscleSets(routines.flatMap((r) => ROUTINES[r]))
  for (const [m, n] of Object.entries(expected)) expect([m, weighted(sets[m as Muscle])]).toEqual([m, n])
})
test('자리 ID는 겹치지 않는다', () => {
  const ids = Object.values(ROUTINES).flat().map((s) => s.id)
  expect(new Set(ids).size).toBe(ids.length)
})
test('오늘 예정된 종목은 대체 후보에서 뺀다', () => {
  expect(substitutesFor('bench', ['chest_press']).map((s) => s.id)).toEqual(['db_bench', 'smith_bench'])
})
test('모든 대체 ID가 종목 목록에 있다', () => {
  for (const e of Object.values(EXERCISES)) for (const s of e.subs) expect(EXERCISES[s.id]).toBeDefined()
})
test('예전 루틴의 모든 자리를 열 수 있다', () => {
  const old = ['squat', 'bench', 'cable_row', 'incline_db', 'seated_leg_curl', 'db_lateral', 'deadlift', 'rdl', 'leg_press', 'chest_press',
    'assist_chinup', 'ohp', 'leg_extension', 'lat_pulldown', 'db_curl', 'pushdown', 'cable_lateral']
  for (const id of old) expect(slotById(id).exerciseId).toBe(id)
})
