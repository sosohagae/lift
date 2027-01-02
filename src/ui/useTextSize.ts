'use client'

import { useEffect } from 'react'

/** 아이폰 본문 크기의 기본값 */
const BASE = 17

/** 기본보다 작게는 줄이지 않고(작은 글자가 11px 아래로 내려간다), 두 배까지만 키운다. */
export const textScale = (bodyPx: number) => Math.min(2, Math.max(1, bodyPx / BASE))

/** 아이폰 설정의 글자 크기를 따른다. 사파리의 -apple-system-body가 설정값이라 rem 기준을 그 비율로 키운다. */
export function useTextSize() {
  useEffect(() => {
    if (!CSS.supports('-webkit-touch-callout', 'none')) return // 맥의 사파리는 같은 이름이 13px이라 아이폰만 본다.
    const apply = () => {
      const probe = document.createElement('span')
      probe.style.font = '-apple-system-body'
      document.body.append(probe)
      const scale = textScale(parseFloat(getComputedStyle(probe).fontSize))
      probe.remove()
      document.documentElement.style.fontSize = scale === 1 ? '' : `${scale * 100}%`
    }
    apply()
    // 설정에서 바꾸고 돌아오면 바로 맞춘다.
    document.addEventListener('visibilitychange', apply)
    return () => document.removeEventListener('visibilitychange', apply)
  }, [])
}
