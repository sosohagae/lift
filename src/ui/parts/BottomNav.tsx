import { Activity, CalendarDays, LayoutGrid } from 'lucide-react'

export type Tab = 'today' | 'calendar' | 'body'
const TABS = [['today', '오늘', LayoutGrid], ['calendar', '캘린더', CalendarDays], ['body', '몸상태', Activity]] as const

export function BottomNav({ at, onChange }: { at: Tab; onChange: (tab: Tab) => void }) {
  return (
    <nav className="nav" aria-label="화면">
      {TABS.map(([id, name, Icon]) => (
        <button key={id} type="button" aria-current={id === at ? 'page' : undefined} onClick={() => onChange(id)}>
          <Icon size={18} aria-hidden />{name}
        </button>
      ))}
    </nav>
  )
}
