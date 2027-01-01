import type { Effort, Workout } from './types'

/** 애플워치와 같은 구간: 1~3 쉬움, 4~6 보통, 7~8 힘듦, 9~10 최대 */
export const effortLabel = (n: number) => (n <= 3 ? '쉬움' : n <= 6 ? '보통' : n <= 8 ? '힘듦' : '최대')
export const isHard = (n: number | null) => n !== null && n >= 7
export const isMax = (n: number | null) => n !== null && n >= 9

/** 예전 기록은 좋음/힘듦만 있다. 같은 뜻의 숫자로 읽고 기록 자체는 바꾸지 않는다. */
export const effortOf = (w: Pick<Workout, 'effort' | 'recovery'>): Effort | null =>
  w.effort ?? (w.recovery === 'poor' ? 8 : w.recovery === 'good' ? 5 : null)
