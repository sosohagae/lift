import { dayMarks, periodRange, summarize } from '@/rules/summary'
import { full, item, workout } from './helpers'

test('주, 월, 년의 범위', () => {
  expect(periodRange('week', '2027-01-06')).toEqual({ from: '2027-01-03', to: '2027-01-09' })
  expect(periodRange('month', '2027-02-10')).toEqual({ from: '2027-02-01', to: '2027-02-28' })
  expect(periodRange('month', '2027-12-31')).toEqual({ from: '2027-12-01', to: '2027-12-31' })
  expect(periodRange('year', '2027-01-06')).toEqual({ from: '2027-01-01', to: '2027-12-31' })
})
test('A와 B를 한 번씩 하면 설계의 주당 세트가 나온다', () => {
  const s = summarize([full('A', '2027-01-04'), full('B', '2027-01-07')], '2027-01-03', '2027-01-09')
  expect(s).toMatchObject({ counts: { A: 1, B: 1, C: 0, D: 0 }, total: 2, minutes: 120 })
  expect(s.muscles).toMatchObject({ chest: { direct: 6, indirect: 0 }, back: { direct: 7, indirect: 0 }, biceps: { direct: 1, indirect: 7 } })
})
test('준비 세트와 지운 운동은 세지 않는다', () => {
  const squat = item('squat', '2027-01-04', { reps: [10, 8] })
  squat.sets[0].warmup = true
  const s = summarize([workout('A', '2027-01-04', [squat]), full('A', '2027-01-05', {}, { deletedAt: 1 })], '2027-01-03', '2027-01-09')
  expect([s.total, s.muscles.quad.direct, s.muscles.chest.direct]).toEqual([1, 1, 0])
})
test('대체 종목과 추가 세트는 실제로 한 부위에 센다', () => {
  const sub = { ...item('bench', '2027-01-04', { as: 'pushdown', reps: [8, 8, 8, 8] }), extraSets: 1 }
  const { muscles } = summarize([workout('A', '2027-01-04', [sub])], '2027-01-03', '2027-01-09')
  expect([muscles.triceps.direct, muscles.chest.direct]).toEqual([4, 0])
})
test('같은 날 둘 다 하면 둘 다 표시한다', () =>
  expect(dayMarks([full('A', '2027-01-04'), full('B', '2027-01-04'), full('B', '2027-01-07')])).toEqual({ '2027-01-04': ['A', 'B'], '2027-01-07': ['B'] }))
