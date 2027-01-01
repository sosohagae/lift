import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import './globals.css'
import { Providers } from './providers'

// 글꼴은 앱 파일과 함께 보관돼 인터넷 없이도 나온다.
const wanted = localFont({ src: './fonts/WantedSansVariable.woff2', weight: '400 1000', display: 'swap', variable: '--font-wanted' })

export const metadata: Metadata = {
  title: 'LIFT',
  description: '오늘 할 루틴과 다음 무게',
  appleWebApp: { capable: true, title: 'LIFT', statusBarStyle: 'default' },
  icons: { icon: '/icon-192.png', apple: '/apple-touch-icon.png' },
}
export const viewport: Viewport = { themeColor: '#e9f4fc', viewportFit: 'cover', width: 'device-width', initialScale: 1 }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko" className={wanted.variable}>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  )
}
