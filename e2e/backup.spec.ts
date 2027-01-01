import { expect, type Page, test } from '@playwright/test'
import { execSync } from 'node:child_process'
import { full } from '../tests/rules/helpers'
import { complete, open, start, stored } from './helpers'

// 로컬 Supabase가 필요하다: npx supabase start
type Local = { API_URL: string; SECRET_KEY: string; PUBLISHABLE_KEY: string }
let local: Local
const PASSWORD = 'local-test-only'
// 로그인 만료 시각이 맞도록 실제 시각을 쓴다. 서버 라이브러리가 몇 초 재시도하므로 실패 문구는 넉넉히 기다린다.
const seoul = new Date(Date.now() + 9 * 3600_000).toISOString()
const now = { date: seoul.slice(0, 10), time: seoul.slice(11, 16) }
const RETRY = { timeout: 15_000 }
test.setTimeout(40_000)
test.beforeAll(() => {
  local = JSON.parse(execSync('npx supabase status -o json', { stdio: ['ignore', 'pipe', 'ignore'] }).toString())
})
const admin = (path: string, init: RequestInit = {}) =>
  fetch(`${local.API_URL}${path}`, { ...init, headers: { apikey: local.SECRET_KEY, 'content-type': 'application/json' } })

async function newUser() {
  const email = `t${crypto.randomUUID()}@test.invalid`
  const response = await admin('/auth/v1/admin/users', { method: 'POST', body: JSON.stringify({ email, password: PASSWORD, email_confirm: true }) })
  expect(response.ok).toBe(true)
  return { email, id: (await response.json()).id as string }
}
const serverRows = async (userId: string) =>
  (await (await admin(`/rest/v1/records?user_id=eq.${userId}&select=kind,id,data,deleted_at`)).json()) as { kind: string; id: string; deleted_at: string | null }[]

async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel('이메일').fill(email)
  await page.getByLabel('비밀번호', { exact: true }).fill(password)
  await page.getByRole('button', { name: '로그인', exact: true }).click()
}
const tab = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()
const card = (page: Page) => page.getByRole('region', { name: '백업' })

test('오프라인 기록이 백업되고, 새 브라우저에서 모두 돌아온다', async ({ page, context, browser }) => {
  const user = await newUser()
  await open(page, now)
  await tab(page, '몸상태')
  await signIn(page, user.email, 'wrong-password')
  await expect(page.getByText('이메일이나 비밀번호가 맞지 않아요')).toBeVisible()
  await signIn(page, user.email)
  await expect(card(page).getByText('모두 백업됨')).toBeVisible()

  await page.evaluate(() => navigator.serviceWorker.ready.then(() => {}))
  await context.setOffline(true)
  await tab(page, '오늘')
  await start(page)
  await complete(page, '준비 1세트')
  await complete(page, '1세트')
  await page.getByRole('button', { name: '더보기' }).click()
  await page.getByRole('button', { name: '운동 끝내기' }).click()
  await page.getByRole('button', { name: '끝내기', exact: true }).click()
  await expect(page.getByText('루틴 B', { exact: true })).toBeVisible()
  await page.reload()
  await tab(page, '몸상태')
  await expect(card(page).getByText('대기 1개')).toBeVisible()
  await expect(card(page).getByText('지금은 백업하지 못했어요')).toBeVisible(RETRY)
  await context.setOffline(false)
  await expect(card(page).getByText('모두 백업됨')).toBeVisible()
  expect((await serverRows(user.id)).filter((r) => r.kind === 'workouts')).toHaveLength(1)

  // 기록이 하나도 없는 새 휴대폰
  const fresh = await browser.newContext({ locale: 'ko-KR', timezoneId: 'Asia/Seoul', viewport: { width: 390, height: 844 } })
  const phone = await fresh.newPage()
  await phone.goto('http://localhost:3210/')
  await phone.getByRole('button', { name: '내 기록 불러오기' }).click()
  await signIn(phone, user.email)
  await expect(phone.getByText('루틴 B', { exact: true })).toBeVisible()
  await tab(phone, '캘린더')
  await expect(phone.getByRole('button', { name: new RegExp(`${Number(now.date.slice(8))}일, 루틴 A`) })).toBeVisible()
  const [a, b] = await Promise.all([stored(page), stored(phone)])
  expect(b).toEqual(a)
  await fresh.close()
})

test.describe('서버가 답하지 않을 때', () => {
  // 서비스 워커가 있으면 WebKit에서 요청을 가로챌 수 없다.
  test.use({ serviceWorkers: 'block' })

  test('복구가 실패하면 빈 상태로 시작하지 않는다', async ({ page }) => {
    const user = await newUser()
    await admin('/rest/v1/records', { method: 'POST', body: JSON.stringify([
      { user_id: user.id, kind: 'settings', id: 'app', rev: 1, data: { id: 'app', rev: 1, deletedAt: null, onboardedOn: '2027-01-01', painBreakFrom: null, exercises: {}, setChanges: [] } },
    ]) })
    await page.route('**/rest/v1/records*', (r) => r.abort())
    await page.goto('/')
    await page.getByRole('button', { name: '내 기록 불러오기' }).click()
    await signIn(page, user.email)
    await expect(page.getByText('기록을 불러오지 못했어요')).toBeVisible(RETRY)
    await expect(page.getByRole('button', { name: '저장하고 시작' })).toBeHidden()
    await page.reload()
    await expect(page.getByText('기록을 불러오는 중이에요')).toBeVisible()
    await expect(page.getByRole('button', { name: '저장하고 시작' })).toBeHidden()
    await expect(page.getByText('기록을 불러오지 못했어요')).toBeVisible(RETRY)
    await page.unroute('**/rest/v1/records*')
    await page.getByRole('button', { name: '다시 시도' }).click()
    await expect(page.getByRole('button', { name: '운동 시작' })).toBeVisible()
  })

  test('서버가 멈춰도 운동하고, 3일이 넘으면 알린다', async ({ page }) => {
    const user = await newUser()
    await open(page, now)
    await tab(page, '몸상태')
    await signIn(page, user.email)
    await expect(card(page).getByText('모두 백업됨')).toBeVisible()
    await page.route(`${local.API_URL}/**`, (r) => r.fulfill({ status: 540, body: '' }))
    await tab(page, '오늘')
    await start(page)
    await complete(page, '준비 1세트')
    await complete(page, '1세트')
    await page.getByRole('button', { name: '더보기' }).click()
    await page.getByRole('button', { name: '운동 끝내기' }).click()
    await page.getByRole('button', { name: '끝내기', exact: true }).click()
    await expect(page.getByText('루틴 B', { exact: true })).toBeVisible()
    await expect(page.getByText('백업이 멈췄어요')).toBeHidden()
    await page.clock.fastForward(73 * 3600_000)
    await page.reload()
    await expect(page.getByText('백업이 멈췄어요')).toBeVisible()
    // 로그인이 만료된 채 멈췄다가 되살아나도 다시 로그인하지 않고 밀린 기록을 보낸다.
    await page.waitForTimeout(3000)
    await page.unroute(`${local.API_URL}/**`)
    await page.reload()
    await tab(page, '몸상태')
    await expect(card(page).getByText('모두 백업됨')).toBeVisible(RETRY)
    expect((await serverRows(user.id)).filter((r) => r.kind === 'workouts')).toHaveLength(1)
  })
})

test('로그아웃해도 기록은 남고, 다른 계정으로는 섞이지 않는다', async ({ page }) => {
  const [one, two] = [await newUser(), await newUser()]
  await open(page, { ...now, workouts: [full('A', now.date)] })
  await tab(page, '몸상태')
  await signIn(page, one.email)
  await expect(card(page).getByText('모두 백업됨')).toBeVisible()
  await page.getByRole('button', { name: '로그아웃' }).click()
  await expect(card(page).getByText(/다시 로그인해 주세요/)).toBeVisible()
  await signIn(page, two.email)
  await expect(card(page).getByText('다른 계정의 기록이 있는 휴대폰이에요')).toBeVisible()
  expect(await serverRows(two.id)).toEqual([])
  expect(await stored(page)).toHaveLength(1)
})
