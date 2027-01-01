import { useEffect, useState } from 'react'

/**
 * 운동 중 화면을 켜 둔다. 아이폰 홈 화면 앱은 iOS 18.4부터 된다.
 * iOS는 화면을 한 번 누른 뒤에만 허용하므로, 앱이 다시 켜져 바로 이어질 때를 위해 누를 때마다 확인한다.
 * 눌렀는데도 실패하면 true를 돌려준다.
 */
export function useWakeLock() {
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    let asking = false
    let gone = false
    const ask = async (touched: boolean) => {
      if (asking || (lock && !lock.released) || document.visibilityState !== 'visible') return
      asking = true
      try {
        lock = await navigator.wakeLock.request('screen')
        if (gone) await lock.release()
        else setFailed(false)
      } catch {
        if (!gone && touched) setFailed(true)
      }
      asking = false
    }
    const onVisible = () => void ask(false)
    const onTouch = () => void ask(true)
    onVisible()
    document.addEventListener('visibilitychange', onVisible)
    document.addEventListener('click', onTouch, true)
    return () => {
      gone = true
      document.removeEventListener('visibilitychange', onVisible)
      document.removeEventListener('click', onTouch, true)
      void lock?.release()
    }
  }, [])
  return failed
}
