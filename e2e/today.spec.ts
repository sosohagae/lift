import { expect, test } from '@playwright/test'
import { full, item, kg, workout } from '../tests/rules/helpers'
import { heading, open, start, stored } from './helpers'

test('첫 실행에서 A를 보고, B로 바꿔 바로 시작한다', async ({ page }) => {
  await open(page)
  await expect(page.getByRole('heading', { name: '오늘의 운동' })).toBeVisible()
  await expect(page.getByText('루틴 A', { exact: true })).toBeVisible()
  await expect(page.getByText('약 54분, 220kcal 소모')).toBeVisible()
  await expect(page.getByText('0 / 14세트')).toBeVisible()
  await expect(page.getByText('3세트 × 8~10회, 50kg')).toBeVisible()
  await expect(page.getByRole('button', { name: '운동 시작' })).toBeInViewport()
  await page.getByRole('radio', { name: 'B', exact: true }).click()
  await page.getByRole('button', { name: /어시스트 친업/ }).press('Enter')
  await expect(page.getByRole('dialog').getByText('추 70')).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '운동 시작' }).click()
  await expect(page.getByRole('button', { name: '준비 1세트 완료' })).toBeVisible()
  expect(await stored(page)).toMatchObject([{ routine: 'B', endedAt: null }])
})

test('이번 주 A와 B를 마치면 C를 1세트씩 권하고, 원래 세트도 고를 수 있다', async ({ page }) => {
  await open(page, { workouts: [full('A', '2027-01-04'), full('B', '2027-01-06')], date: '2027-01-08' })
  await expect(page.getByText('루틴 C', { exact: true })).toBeVisible()
  await expect(page.getByText('0 / 4세트')).toBeVisible()
  await page.getByRole('button', { name: '원래대로 하기' }).click()
  await expect(page.getByText('0 / 8세트')).toBeVisible()
  await page.getByRole('button', { name: '피곤해요' }).click()
  await page.getByRole('button', { name: '가슴', exact: true }).click()
  await expect(page.getByRole('button', { name: '가슴', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByText('피곤한 부위: 가슴')).toBeVisible()
  await expect(page.getByText('체스트 프레스 머신')).toBeHidden()
  await page.getByRole('button', { name: '운동 시작' }).click()
  await expect(page.getByRole('button', { name: '준비 1세트 완료' })).toBeVisible()
  expect((await stored(page)).find((w) => !w.endedAt)).toMatchObject({ routine: 'C', sore: ['chest'], items: [{ slotId: 'c_leg_press' }, { slotId: 'c_cable_row' }, { slotId: 'c_db_lateral' }] })
})

test('지난번에 다 채운 종목은 올린 무게를 보여준다', async ({ page }) => {
  await open(page, { workouts: [
    full('A', '2026-12-25'), full('B', '2026-12-26'), full('A', '2026-12-28', { bench: { reps: [10, 10, 10], rir: 2 } }), full('B', '2026-12-31'),
  ] })
  await expect(page.getByText('42.5kg')).toBeVisible()
  await expect(page.getByText('▲ 2.5kg')).toBeVisible()
})

test('12일 쉬면 안내하고, 아파서 쉬었으면 직접 고르게 한다', async ({ page }) => {
  await open(page, { workouts: [full('A', '2026-12-20'), full('B', '2026-12-23')] })
  await expect(page.getByText('12일 쉬었어요. 오늘은 종목마다 1세트만 줄여요.')).toBeVisible()
  await page.getByRole('button', { name: '아파서 쉬었어요' }).click()
  await expect(page.getByText('아파서 쉰 종목은 무게를 직접 골라 주세요')).toBeVisible()
  await expect(page.getByText(/, 직접 고르기$/)).toHaveCount(5)
  await start(page)
  // 예전 시작 무게(50kg)로 채우지 않고, 고른 무게는 오늘 계획에만 남는다.
  await expect(page.getByRole('button', { name: '준비 1세트 완료' })).toBeDisabled()
  await page.getByLabel('시작 무게', { exact: true }).fill('30')
  await page.getByRole('button', { name: '저장', exact: true }).click()
  await expect(page.getByRole('button', { name: '1세트 무게 30kg', exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: '1세트 무게 30kg', exact: true })).toBeVisible()
})

test('감량은 눌러야 적용된다', async ({ page }) => {
  const low = { bench: { reps: [7, 7, 6] } }
  await open(page, { workouts: [full('A', '2026-12-26', low), full('B', '2026-12-28'), full('A', '2026-12-30', low), full('B', '2027-01-01')] })
  await expect(page.getByText(/, 40kg/).nth(1)).toBeVisible()
  await page.getByRole('button', { name: '벤치 프레스' }).press('Enter')
  await page.getByRole('button', { name: /37.5kg으로 바꾸기/ }).click()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '운동 시작' }).click()
  await expect(page.getByRole('button', { name: '준비 1세트 완료' })).toBeVisible()
  expect((await stored(page)).find((w) => !w.endedAt)!.items[1].plan.weight).toEqual({ value: 37.5, unit: 'kg' })
})

test('예전 루틴의 기록을 열고, 예전 루틴으로 하던 운동을 이어간다', async ({ page }) => {
  const old = ['squat', 'bench', 'cable_row', 'incline_db', 'seated_leg_curl', 'db_lateral']
  const plan = { baseSets: 4, sets: 3, mode: 'reduced' as const, repBonus: 1 }
  const done = workout('A', '2026-12-30', old.map((id) => item(id, '2026-12-30', { weight: kg(40), plan })))
  const active = workout('B', '2027-01-04', ['deadlift', 'leg_press', 'chest_press'].map((id, i) =>
    item(id, '2027-01-04', { plan, ...(i ? { reps: [] } : {}) })), { endedAt: null })
  await open(page, { workouts: [done] })
  await page.getByRole('button', { name: '기록', exact: true }).click()
  await page.getByRole('radio', { name: '년' }).click()
  await page.getByRole('radio', { name: '월' }).click()
  await page.getByRole('button', { name: /이전 달/ }).click()
  await page.getByRole('button', { name: /12월 30일, 루틴 A/ }).click()
  await expect(page.getByRole('button', { name: '인클라인 덤벨 프레스 3세트 고치기' })).toBeVisible()
  await page.evaluate((w) => new Promise<void>((resolve) => {
    const request = indexedDB.open('workout')
    request.onsuccess = () => {
      const tx = request.result.transaction('workouts', 'readwrite')
      tx.objectStore('workouts').put(w)
      tx.oncomplete = () => { request.result.close(); resolve() }
    }
  }), active)
  await page.reload()
  await expect(heading(page)).toHaveText('레그 프레스')
  const saved = await stored(page)
  expect(saved.find((w) => w.id === done.id)!.items).toEqual(done.items)
  expect(saved.find((w) => w.id === active.id)!.items).toEqual(active.items)
})
