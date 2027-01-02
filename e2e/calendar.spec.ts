import { expect, test } from '@playwright/test'
import { full } from '../tests/rules/helpers'
import { open } from './helpers'

const workouts = [full('A', '2027-01-02'), full('A', '2027-01-04', { bench: { reps: [10, 10, 10], rir: 2 } }), full('B', '2027-01-07'), full('C', '2027-01-08')]

test.beforeEach(async ({ page }) => {
  await open(page, { workouts, date: '2027-01-09' })
  await page.getByRole('button', { name: '기록', exact: true }).click()
})
const mark = (page: import('@playwright/test').Page, date: string) =>
  page.locator(`.workout-calendar button[data-date="${date}"]`).evaluate((e) => [getComputedStyle(e).backgroundColor, getComputedStyle(e, '::after').content])

test('A는 하늘색, B는 보라색이고 글자도 보인다', async ({ page }) => {
  const check = async () => {
    expect(await mark(page, '2027-01-04')).toEqual(['rgb(56, 189, 248)', '"A"'])
    expect(await mark(page, '2027-01-07')).toEqual(['rgb(167, 139, 250)', '"B"'])
  }
  await expect(page.getByText('2027년 1월', { exact: true }).first()).toBeVisible()
  await check()
  await page.getByRole('button', { name: /다음 달/ }).click()
  await expect(page.getByText('2027년 2월', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('루틴 A 0회')).toBeVisible()
  await page.getByRole('button', { name: /이전 달/ }).click()
  await expect(page.getByText('2027년 1월', { exact: true }).first()).toBeVisible()
  await check()
  await expect(page.getByText('루틴 A 2회')).toBeVisible()
  await expect(page.getByText('루틴 C 1회')).toBeVisible()
  expect(await mark(page, '2027-01-08')).toEqual(['rgb(52, 211, 153)', '"C"'])
})

test('주와 년으로 바꿔 본다', async ({ page }) => {
  await page.getByRole('radio', { name: '년' }).click()
  await expect(page.getByText('A 2, B 1, C 1')).toHaveCount(1)
  await page.getByRole('radio', { name: '주' }).click()
  await expect(page.getByRole('button', { name: '1월 7일 루틴 B' })).toBeVisible()
  await expect(page.getByRole('img', { name: '직접 8세트, 간접 0세트' })).toHaveCount(1)
  await expect(page.getByText('1 + 9')).toBeVisible()
  await expect(page.getByRole('button', { name: '1월 5일 운동 없음' })).toBeDisabled()
})

test('지난 세트를 고치면 다음 추천이 바뀐다', async ({ page }) => {
  await page.getByRole('button', { name: '오늘', exact: true }).click()
  await page.getByRole('radio', { name: 'A', exact: true }).click()
  await expect(page.getByText('▲ 2.5kg')).toBeVisible()
  await page.getByRole('button', { name: '기록', exact: true }).click()
  await page.locator('.workout-calendar button[data-date="2027-01-04"]').click()
  await expect(page.getByText(/60분, 250kcal 소모/)).toBeVisible()
  await page.getByRole('button', { name: '벤치 프레스 3세트 고치기' }).click()
  await page.getByRole('button', { name: '횟수 줄이기' }).click()
  await expect(page.getByRole('button', { name: '벤치 프레스 3세트 고치기' })).toContainText('9회')
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '오늘', exact: true }).click()
  await page.getByRole('radio', { name: 'A', exact: true }).click()
  await expect(page.getByText('루틴 A', { exact: true })).toBeVisible()
  await expect(page.getByText('▲ 2.5kg')).toBeHidden()
})

test('운동을 지우면 표시와 다음 루틴이 바뀐다', async ({ page }) => {
  await page.getByRole('button', { name: /1월 7일, 루틴 B/ }).click()
  await page.getByRole('button', { name: '운동 기록 지우기' }).click()
  await expect(page.getByText('이 운동 기록을 지울까요?')).toBeVisible()
  await page.getByRole('button', { name: '지우기', exact: true }).click()
  await expect(page.getByRole('button', { name: /1월 7일, 루틴 B/ })).toBeHidden()
  expect((await mark(page, '2027-01-07'))[1]).toBe('none')
  await page.getByRole('button', { name: '오늘', exact: true }).click()
  await expect(page.getByText('루틴 B', { exact: true })).toBeVisible()
})
