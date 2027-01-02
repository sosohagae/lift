import { textScale } from '@/ui/useTextSize'

test('아이폰 글자 크기에 맞춰 1배에서 2배까지 키운다', () => {
  expect([14, 17, 23, 53].map(textScale)).toEqual([1, 1, 23 / 17, 2])
})
