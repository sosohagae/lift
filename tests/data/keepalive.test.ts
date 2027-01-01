import { GET } from '@/app/api/keepalive/route'

const call = (auth?: string) => GET(new Request('http://x/api/keepalive', { headers: auth ? { authorization: auth } : {} }))
const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response('[]'))
beforeEach(() => {
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://db.test')
  vi.stubEnv('CRON_SECRET', 'secret')
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

test('비밀 값이 없거나 틀리면 401이고 서버를 부르지 않는다', async () => {
  expect([(await call()).status, (await call('Bearer no')).status]).toEqual([401, 401])
  vi.stubEnv('CRON_SECRET', '')
  expect((await call('Bearer ')).status).toBe(401)
  expect(fetchMock).not.toHaveBeenCalled()
})
test('맞으면 빈 표만 다섯 번 읽는다', async () => {
  expect((await call('Bearer secret')).status).toBe(200)
  expect(fetchMock).toHaveBeenCalledTimes(5)
  expect(fetchMock.mock.calls.every(([url]) => url.startsWith('https://db.test/rest/v1/heartbeat?'))).toBe(true)
})
test('한 번이라도 실패하면 502이고 주소를 내보내지 않는다', async () => {
  fetchMock.mockResolvedValueOnce(new Response('[]')).mockResolvedValueOnce(new Response('[]')).mockResolvedValueOnce(new Response('', { status: 540 }))
  const response = await call('Bearer secret')
  expect([response.status, await response.text()]).toEqual([502, '{"ok":false}'])
})
