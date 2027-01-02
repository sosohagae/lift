import { expect, type Page } from '@playwright/test'
import type { Measure, Workout } from '../src/rules/types'

export const TODAY = '2027-01-04'

export async function open(page: Page, seed: { workouts?: Workout[]; measures?: Measure[]; date?: string; time?: string } = {}) {
  await page.clock.install({ time: new Date(`${seed.date ?? TODAY}T${seed.time ?? '19:00'}:00+09:00`) })
  await page.goto('/')
  await page.getByRole('button', { name: '저장하고 시작' }).click()
  await expect(page.getByRole('button', { name: '운동 시작' })).toBeVisible()
  if (seed.workouts || seed.measures) {
    await page.evaluate(({ workouts = [], measures = [] }) => new Promise<void>((resolve, reject) => {
      const request = indexedDB.open('workout')
      request.onsuccess = () => {
        const tx = request.result.transaction(['workouts', 'measures'], 'readwrite')
        for (const w of workouts) tx.objectStore('workouts').put(w)
        for (const m of measures) tx.objectStore('measures').put(m)
        tx.oncomplete = () => { request.result.close(); resolve() }
        tx.onerror = () => reject(tx.error)
      }
    }), seed)
    await page.reload()
    await expect(page.getByRole('button', { name: '운동 시작' })).toBeVisible()
  }
}

export const stored = (page: Page): Promise<Workout[]> =>
  page.evaluate(() => new Promise((resolve) => {
    const request = indexedDB.open('workout')
    request.onsuccess = () => {
      const all = request.result.transaction('workouts').objectStore('workouts').getAll()
      all.onsuccess = () => { request.result.close(); resolve(all.result) }
    }
  }))

/** 두 번 누름 방지 시간이 지난 뒤 누른다. */
export async function complete(page: Page, name: string) {
  const button = page.getByRole('button', { name: `${name} 완료`, exact: true })
  await expect(button).toBeEnabled()
  await page.clock.fastForward(700)
  await button.click()
  await expect(button).toHaveAttribute('aria-pressed', 'true', { timeout: 1000 }).catch(() => {}) // 마지막 세트면 다음 종목으로 넘어간다
}
export const start = (page: Page) => page.getByRole('button', { name: '운동 시작' }).click()
export const skipItem = async (page: Page) => {
  await page.getByRole('button', { name: '종목 바꾸기' }).click()
  const before = await page.locator('h1').textContent()
  await page.getByRole('button', { name: /건너뛰기$/ }).last().click()
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText(before!)
}
export const heading = (page: Page) => page.getByRole('heading', { level: 1 })
