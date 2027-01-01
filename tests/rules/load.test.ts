import { effectiveKg, relativeChange, stepWeight } from '@/rules/load'
import { kg, lb } from './helpers'

test('친업은 추 번호가 내려가야 어렵다', () => {
  expect(stepWeight(lb(70), lb(10), 'assist', 'harder')).toEqual(lb(60))
  expect(effectiveKg(lb(70), 'assist', 70)).toBeCloseTo(38.25, 2)
  expect(relativeChange(lb(70), lb(60), 'assist', 70)).toBeCloseTo(0.119, 3)
})
test('50kg에서 52.5kg은 5%', () => expect(relativeChange(kg(50), kg(52.5), 'total', 70)).toBeCloseTo(0.05))
test('0보다 작은 무게는 없고, 친업 보조만 0이 된다', () => {
  expect(stepWeight(kg(1), kg(1), 'perHand', 'easier')).toBeNull()
  expect(stepWeight(lb(10), lb(10), 'assist', 'harder')).toEqual(lb(0))
  expect(stepWeight(lb(5), lb(10), 'assist', 'harder')).toBeNull()
})
