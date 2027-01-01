import { BottomSheet } from '@astryxdesign/core/BottomSheet'
import { Button } from '@astryxdesign/core/Button'
import type { ReactNode } from 'react'

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <BottomSheet isOpen height="hug" label={title} onOpenChange={(open) => { if (!open) onClose() }}>
      <div className="sheet">
        <h2>{title}</h2>
        {children}
        <Button label="닫기" variant="ghost" onClick={onClose} />
      </div>
    </BottomSheet>
  )
}
