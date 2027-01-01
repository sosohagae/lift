import { addDays, assistAdjustment, bodyRef, muscleTrend } from '@/rules/body'
import { lb, measure } from './helpers'

const today = '2027-03-31'
const weights = (...list: [number, number][]) => list.map(([ago, v]) => measure('weight', addDays(today, -ago), v))

test('7일 3회 중앙값', () =>
  expect(bodyRef(weights([5, 70], [3, 72], [0, 70.5]), today)).toEqual({ kg: 70.5, status: 'stable' }))
test('7일 2회는 임시값', () =>
  expect(bodyRef(weights([5, 70], [1, 71]), today)).toEqual({ kg: 71, status: 'provisional' }))
test('31일 전 값뿐이면 없음', () => expect(bodyRef(weights([31, 70]), today)).toEqual({ kg: null, status: 'none' }))
test('직접 입력한 값은 표준 측정이 없을 때만 쓴다', () => {
  const typed = measure('weight', today, 80, { standard: false })
  expect(bodyRef([typed], today)).toEqual({ kg: 80, status: 'provisional' })
  expect(bodyRef([...weights([2, 70]), typed], today).kg).toBe(70)
})
test('지운 기록은 쓰지 않는다', () =>
  expect(bodyRef([measure('weight', today, 70, { deletedAt: 1 })], today).status).toBe('none'))

const muscle = (gap: number, a: number, b: number, c: number) =>
  [measure('muscle', addDays(today, -gap), a), measure('muscle', addDays(today, -20), b), measure('muscle', today, c)]
test('인바디 56일 간격, 차이 0.5는 불확실', () =>
  expect(muscleTrend(muscle(56, 33, 33.5, 34), today)).toEqual({ status: 'uncertain', diffKg: 0.5 }))
test('인바디 증가', () => expect(muscleTrend(muscle(56, 33, 34, 36), today)).toEqual({ status: 'up', diffKg: 1.5 }))
test('인바디 55일 간격은 자료 부족', () => expect(muscleTrend(muscle(55, 33, 34, 36), today).status).toBe('insufficient'))
const net = 38.25
test('친업 보정: 두 번의 차이가 반대 방향이면 그대로', () => {
  const m = ([['24', 76], ['28', 76], ['30', 64], ['31', 64]] as const).map(([d, v]) => measure('weight', `2027-03-${d}`, v))
  expect(assistAdjustment(lb(70), lb(10), net, m, today)).toBeNull()
})
test('친업 보정: 기준 체중이 두 번 모두 73면 80번', () =>
  expect(assistAdjustment(lb(70), lb(10), net, weights([4, 73], [3, 73], [2, 73], [1, 73]), today)).toEqual(lb(80)))
test('친업 유지: 72면 그대로', () =>
  expect(assistAdjustment(lb(70), lb(10), net, weights([4, 72], [3, 72], [2, 72], [1, 72]), today)).toBeNull())
test('친업: 한 번만 벗어나면 그대로', () =>
  expect(assistAdjustment(lb(70), lb(10), net, weights([5, 70], [4, 70], [3, 73], [2, 70], [1, 73], [0, 73]), today)).toBeNull())
