import { defineConfig, devices } from '@playwright/test'

const phone = { viewport: { width: 390, height: 844 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
/** 화면 검사는 로컬 Supabase만 쓴다. 실제 서버의 기록을 건드리지 않는다. 키는 모든 로컬 설치가 같은 공개 기본값이다. */
const localServer = {
  NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:55321',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH',
}
export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  use: { baseURL: 'http://localhost:3210', ...phone },
  projects: [
    { name: 'webkit', use: { ...devices['iPhone 14'], ...phone } },
    { name: 'chromium', use: { ...devices['Pixel 7'], ...phone } },
  ],
  webServer: {
    command: 'npm run build && npm run start -- -p 3210',
    url: 'http://localhost:3210',
    env: localServer,
    reuseExistingServer: false,
    timeout: 180_000,
  },
})
