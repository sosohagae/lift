import { expect, test } from '@playwright/test'
import { full } from '../tests/rules/helpers'
import { complete, heading, open, skipItem, start, stored } from './helpers'

test.beforeEach(async ({ page }, info) => {
  if (info.title.startsWith('통증')) return
  await open(page)
  if (info.title.includes('첫날')) await page.getByRole('radio', { name: 'B', exact: true }).click()
  await start(page)
})

test('세트를 기록하면 휴식이 시작되고, 다른 앱에 다녀와도 시간이 맞다', async ({ page }) => {
  await complete(page, '준비 1세트')
  await expect(page.getByRole('timer')).toHaveText(/^(1:00|0:5\d)$/)
  await complete(page, '1세트')
  await expect(page.getByRole('timer')).toHaveText(/^2:(30|2\d)$/)
  await page.clock.fastForward(60_000)
  await expect(page.getByRole('timer')).toHaveText(/^1:(30|2\d)$/)
  await page.getByRole('button', { name: '+30초' }).click()
  await expect(page.getByRole('timer')).toHaveText(/^(2:00|1:5\d)$/)
  await page.clock.fastForward(121_000)
  await page.getByRole('button', { name: '다음 세트 시작' }).click()
  await expect(page.getByRole('timer')).toBeHidden()
})

test('완료를 두 번 눌러도 세트는 하나', async ({ page }) => {
  await complete(page, '준비 1세트')
  await page.clock.fastForward(700)
  await page.getByRole('button', { name: '1세트 완료', exact: true }).dblclick()
  await expect(page.getByText('3세트 중 1세트 완료')).toBeVisible()
  expect((await stored(page))[0].items[0].sets.filter((s) => !s.warmup)).toHaveLength(1)
})

test('새로고침해도 이어지고, 여유 횟수를 기록한다', async ({ page }) => {
  await complete(page, '준비 1세트')
  for (const n of [1, 2, 3]) await complete(page, `${n}세트`)
  await page.getByRole('radio', { name: '2', exact: true }).click()
  await expect(page.getByText(/몇 번 더 할 수 있었나요/)).toBeHidden()
  expect((await stored(page))[0].items[0].sets.at(-1)!.rir).toBe(2)
  await complete(page, '준비 1세트')
  await complete(page, '1세트')
  await complete(page, '2세트')
  await page.reload()
  await expect(heading(page)).toHaveText('벤치 프레스')
  await expect(page.getByText('3세트 중 2세트 완료')).toBeVisible()
  await expect(page.getByRole('button', { name: '3세트 완료', exact: true })).toBeEnabled()
})

test('무게를 눌러 조절하고, 지난 세트도 고친다', async ({ page }) => {
  await skipItem(page)
  await complete(page, '준비 1세트')
  await page.getByRole('button', { name: /^1세트 무게/ }).click()
  await page.getByRole('button', { name: '무게 늘리기' }).click()
  await expect(page.getByRole('button', { name: '1세트 무게 42.5kg' })).toBeVisible()
  await expect(page.getByRole('button', { name: '1세트 횟수 8회', exact: true })).toBeVisible()
  await complete(page, '1세트')
  await page.getByRole('button', { name: '1세트 횟수 8회', exact: true }).click()
  await page.getByRole('button', { name: '횟수 늘리기' }).click()
  await expect(page.getByRole('button', { name: '1세트 횟수 9회', exact: true })).toBeVisible()
  expect((await stored(page))[0].items[1].sets.at(-1)).toMatchObject({ reps: 9, weight: { value: 42.5 } })
  await page.getByRole('button', { name: '이 세트 지우기' }).click()
  await expect(page.getByText('3세트 중 0세트 완료')).toBeVisible()
  await page.getByRole('button', { name: '되돌리기' }).click()
  await expect(page.getByText('3세트 중 1세트 완료')).toBeVisible()
})

test('첫날 무게를 정하고, 한 종목을 끝낸 뒤 다음으로 간다', async ({ page }) => {
  await skipItem(page)
  await skipItem(page)
  await expect(heading(page)).toHaveText('체스트 프레스 머신')
  await page.getByLabel('시작 무게', { exact: true }).fill('45')
  await page.getByLabel('한 칸', { exact: true }).fill('5')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await complete(page, '1세트')
  await expect(page.getByRole('timer')).toHaveText(/^(2:00|1:5\d)$/)
  await expect(page.getByRole('button', { name: '2세트 무게 45kg' })).toBeVisible()
  await complete(page, '2세트')
  await expect(heading(page)).toHaveText('체스트 프레스 머신')
  await complete(page, '3세트')
  await expect(heading(page)).toHaveText('레그 익스텐션')
  await expect(page.getByText('다음: 레그 익스텐션')).toBeVisible()
})

test('횟수가 크게 줄면 더 쉬라고 알리고, 45분부터 남은 시간을 센다', async ({ page }) => {
  await complete(page, '준비 1세트')
  await complete(page, '1세트')
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: '횟수 줄이기' }).click()
  await complete(page, '2세트')
  await expect(page.getByText(/횟수가 많이 줄었어요/)).toBeVisible()
  await page.clock.fastForward('46:00')
  await page.getByRole('button', { name: '레터럴 레이즈 1세트 빼기' }).click()
  await expect(page.getByRole('button', { name: '바벨 로우 1세트 빼기' })).toBeVisible()
  expect((await stored(page))[0].items.find((i) => i.slotId === 'db_lateral')).toMatchObject({ extraSets: -1, plan: { sets: 3 } })
  await page.clock.fastForward('15:00')
  await page.getByRole('button', { name: '끝내러 가기' }).click()
  await page.getByRole('button', { name: '끝내기', exact: true }).click()
  await expect(page.getByRole('button', { name: '운동 시작' })).toBeVisible()
  expect((await stored(page))[0].items.find((i) => i.slotId === 'db_lateral')!.stop).toBe('schedule')
})

test('종목 바꾸기는 오늘만 바뀐다', async ({ page }) => {
  await skipItem(page)
  await page.getByRole('button', { name: '종목 바꾸기' }).click()
  await page.getByRole('button', { name: '덤벨 벤치 프레스' }).click()
  await expect(heading(page)).toHaveText('덤벨 벤치 프레스')
  await page.getByLabel('시작 무게', { exact: true }).fill('16')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await complete(page, '준비 1세트')
  await complete(page, '1세트')
  await page.getByRole('button', { name: '더보기' }).click()
  await page.getByRole('button', { name: '운동 끝내기' }).click()
  await page.getByRole('radio', { name: '9 최대' }).click()
  await expect(page.getByText('9 최대')).toBeVisible()
  await page.getByRole('button', { name: '끝내기', exact: true }).click()
  await expect(page.getByText('루틴 B', { exact: true })).toBeVisible()
  expect((await stored(page))[0].effort).toBe(9)
  await page.getByRole('radio', { name: 'A', exact: true }).click()
  await expect(page.getByText('벤치 프레스', { exact: true })).toBeVisible()
})

test('통증으로 멈춘 종목은 다음에 직접 선택한다', async ({ page }) => {
  await open(page, { workouts: [full('A', '2026-12-29'), full('B', '2027-01-01')] })
  await start(page)
  await page.getByRole('button', { name: '더보기' }).click()
  await page.getByRole('button', { name: '이 종목 그만하기' }).click()
  await page.getByRole('button', { name: '아파요' }).click()
  await expect(heading(page)).toHaveText('벤치 프레스')
  await complete(page, '준비 1세트')
  await complete(page, '1세트')
  await page.getByRole('button', { name: '더보기' }).click()
  await page.getByRole('button', { name: '운동 끝내기' }).click()
  await page.getByRole('button', { name: '끝내기', exact: true }).click()
  await page.getByRole('radio', { name: 'A', exact: true }).click()
  await expect(page.getByText('확인 필요')).toHaveCount(1)
  await page.getByRole('button', { name: '스쿼트' }).press('Enter')
  await expect(page.getByText(/가벼운 무게를 직접 골라요/)).toBeVisible()
  await expect(page.getByRole('dialog').getByText('직접 고르기', { exact: true })).toBeVisible()
  await expect(page.getByRole('dialog').getByText(/kg/)).toHaveCount(0)
})

test('저장이 실패하면 입력을 지키고 알린다', async ({ page }) => {
  await page.getByRole('button', { name: '횟수 늘리기' }).click()
  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put
    IDBObjectStore.prototype.put = function () { IDBObjectStore.prototype.put = put; throw new DOMException('가득 참', 'QuotaExceededError') }
  })
  await page.clock.fastForward(700)
  await page.getByRole('button', { name: '준비 1세트 완료' }).click()
  await expect(page.getByText('저장하지 못했어요. 다시 눌러 주세요')).toBeVisible()
  await expect(page.getByRole('button', { name: '준비 1세트 횟수 9회' })).toBeVisible()
  await complete(page, '준비 1세트')
  await expect(page.getByText('저장하지 못했어요. 다시 눌러 주세요')).toBeHidden()
})

test('일시정지하면 기록을 막고 다시 이어간다', async ({ page }) => {
  await page.getByRole('button', { name: '더보기' }).click()
  await page.getByRole('button', { name: '일시정지' }).click()
  await expect(page.getByRole('button', { name: '준비 1세트 완료' })).toBeDisabled()
  await page.getByRole('button', { name: '계속하기' }).click()
  await complete(page, '준비 1세트')
})

test('끝내지 않고 다음 날 열면 어제 기록으로 끝낼 수 있다', async ({ page }) => {
  await complete(page, '준비 1세트')
  await complete(page, '1세트')
  await page.clock.fastForward('24:00:00')
  await page.reload()
  await page.getByRole('button', { name: '여기서 끝내기' }).click()
  await page.getByRole('button', { name: '끝내기', exact: true }).click()
  await expect(page.getByText('마지막 운동 1일 전')).toBeVisible()
  expect((await stored(page))[0].localDate).toBe('2027-01-04')
})

test('작은 화면에서 첫날 입력과 여유 횟수가 겹쳐도 휴식이 보인다', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 667 })
  await skipItem(page)
  await page.getByRole('button', { name: '나중에', exact: true }).click()
  for (const n of [1, 2, 3, 4]) await complete(page, `${n}세트`)
  await expect(heading(page)).toHaveText('체스트 프레스 머신')
  await expect(page.getByText(/몇 번 더 할 수 있었나요/)).toBeInViewport()
  await expect(page.getByRole('timer')).toBeInViewport({ ratio: 1 })
  await page.getByLabel('시작 무게', { exact: true }).fill('45')
  await page.getByRole('button', { name: '한 칸은 나중에' }).click()
  await expect(page.getByRole('button', { name: '1세트 무게 45kg' })).toBeVisible()
})

test('화면을 켜 두고, 앱이 다시 켜지면 한 번 눌렀을 때 다시 켜 둔다', async ({ page }) => {
  await page.addInitScript(() => {
    // iOS처럼 누른 적이 있어야 허용한다.
    const w = window as unknown as { locks: number }
    w.locks = 0
    let touched = false
    addEventListener('click', () => { touched = true }, true)
    Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => {
      if (!touched) throw new DOMException('누른 적 없음', 'NotAllowedError')
      w.locks++
      return { released: false, release: async () => {} }
    } } })
  })
  await expect(heading(page)).toHaveText('스쿼트')
  const locks = () => page.evaluate(() => (window as unknown as { locks: number }).locks)
  await page.reload()
  await expect(heading(page)).toHaveText('스쿼트')
  expect(await locks()).toBe(0)
  await expect(page.getByText('화면이 꺼질 수 있어요')).toBeHidden()
  await page.getByRole('button', { name: '횟수 늘리기' }).click()
  await expect.poll(locks).toBe(1)
  await page.getByRole('button', { name: '횟수 늘리기' }).click()
  expect(await locks()).toBe(1)
})
