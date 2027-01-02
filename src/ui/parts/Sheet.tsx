import { BottomSheet } from '@astryxdesign/core/BottomSheet'
import { IconButton } from '@astryxdesign/core/IconButton'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <BottomSheet isOpen height="hug" label={title} onOpenChange={(open) => { if (!open) onClose() }}>
      <div className="sheet">
        <div className="sheet-head">
          <IconButton label="닫기" icon={<X size={20} />} variant="ghost" onClick={onClose} />
          <h2>{title}</h2>
        </div>
        {children}
      </div>
    </BottomSheet>
  )
}
