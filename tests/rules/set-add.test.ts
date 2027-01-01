import { addDays } from '@/rules/body'
import { suggestSetAdd } from '@/rules/set-add'
import type { PlanInput } from '@/rules/session'
import type { ItemSpec } from './helpers'
import { full, input, kg } from './helpers'

const today = '2027-03-29'
const grow = (min: number, sets: number, n: number) =>
  ({ reps: Array.from({ length: sets }, (_, s) => min + (s < n % 4 ? 1 : 0)), weight: kg(40 + Math.floor(n / 4) * 2.5) })
/** 주 2회 8주, 50분. 벤치만 제자리이고 나머지는 횟수가 늘고 있다. */
function eligible(specs: (n: number) => Record<string, ItemSpec> = () => ({})): PlanInput {
  const workouts = Array.from({ length: 16 }, (_, i) => {
    const n = Math.floor(i / 2)
    const w = full(i % 2 ? 'B' : 'A', addDays(today, -(55 - n * 7 - (i % 2) * 3)), {
      squat: grow(8, 3, n), barbell_row: grow(10, 3, n), db_lateral: grow(12, 3, n), assist_chinup: grow(8, 4, n),
      chest_press: grow(8, 3, n), leg_extension: { reps: [12 + (n % 4), 12] }, db_curl: { reps: [10 + (n % 4)] }, bench: { reps: [9, 9, 9] }, ...specs(n),
    }, { effort: 7 })
    for (const s of w.items) if (['squat', 'bench', 'deadlift', 'ohp'].includes(s.slotId)) s.sets.unshift({ ...s.sets[0], id: `${w.id}${s.slotId}`, warmup: true })
    return { ...w, startedAt: w.items.at(-1)!.sets.at(-1)!.at - 50 * 60_000 }
  })
  return input({ workouts, today, sore: [] })
}
const without = (edit: (a: PlanInput) => void) => {
  const a = eligible()
  edit(a)
  return suggestSetAdd(a)
}

test('가슴이 정체되고 회복이 좋으면 체스트 프레스 1세트 제안', () =>
  expect(suggestSetAdd(eligible())).toEqual({ exerciseId: 'chest_press', muscle: 'chest', routine: 'B' }))
test('정상으로 마친 핵심 운동이 11번', () =>
  expect(without((a) => a.workouts.slice(0, 5).forEach((w) => { w.items[4].stop = 'schedule' }))).toBeNull())
test('줄이거나 복귀한 날은 정상으로 세지 않는다', () =>
  expect(without((a) => a.workouts.slice(0, 5).forEach((w) => { w.items[4].plan.mode = 'reduced' }))).toBeNull())
test('운동한 주 5주', () => expect(without((a) => { a.workouts = a.workouts.slice(6) })).toBeNull())
test('회복을 답하지 않았거나 가슴이 피곤하거나 최근 최대 강도', () => {
  expect(without((a) => { a.sore = null })).toBeNull()
  expect(without((a) => { a.sore = ['chest'] })).toBeNull()
  expect(without((a) => { a.workouts[13].effort = 9 })).toBeNull()
})
test('27일 전에 세트를 늘림', () =>
  expect(without((a) => { a.setChanges = [{ id: 'c', exerciseId: 'db_curl', muscle: 'biceps', acceptedOn: addDays(today, -27) }] })).toBeNull())
test('아프다고 표시했으면 제안하지 않는다', () => expect(without((a) => { a.painFrom = today })).toBeNull())
test('실제로 한 추가 세트까지 7일 12세트에 이르렀으면 제안하지 않는다', () =>
  expect(without((a) => { const i = a.workouts[12].items[1]; i.sets.push(...[1, 2, 3, 4, 5, 6].map((n) => ({ ...i.sets[1], id: `x${n}` }))) })).toBeNull())
test('실제 시간이 52분이면 55분을 넘긴다', () =>
  expect(without((a) => a.workouts.forEach((w) => { w.startedAt -= 2 * 60_000 }))).toBeNull())
test('가슴 종목이 감량이나 증량 차례면 미룬다', () => {
  const low = eligible(() => ({ bench: { reps: [7, 7, 7] } }))
  expect(suggestSetAdd(low)).toBeNull()
  const up = eligible(() => ({ chest_press: { reps: [12, 12, 12], rir: 2 } }))
  up.settings = { chest_press: { step: kg(2.5), equipment: '', restSec: null, start: null } }
  expect(suggestSetAdd(up)).toBeNull()
})
