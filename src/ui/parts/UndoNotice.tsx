import { Button } from '@astryxdesign/core/Button'

/** 스스로 사라지지 않는다. 다음 동작을 하거나 화면을 벗어날 때까지 남는다. */
export function UndoNotice({ text, onUndo }: { text: string; onUndo: () => void }) {
  return (
    <div className="notice" role="status">
      <span className="grow">{text}</span>
      <Button size="sm" variant="ghost" label="되돌리기" onClick={onUndo} />
    </div>
  )
}
