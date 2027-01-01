'use client'

import koKR from '@astryxdesign/core/locales/ko-KR.json'
import { InternationalizationProvider } from '@astryxdesign/core/i18n'
import { Theme } from '@astryxdesign/core/theme'
import { neutralTheme } from '@astryxdesign/theme-neutral/built'

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <Theme theme={neutralTheme} mode="light">
      <InternationalizationProvider locale="ko-KR" messages={{ 'ko-KR': koKR }}>
        {children}
      </InternationalizationProvider>
    </Theme>
  )
}
