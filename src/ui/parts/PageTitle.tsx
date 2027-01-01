import { Heading } from '@astryxdesign/core/Heading'
import type { ReactNode } from 'react'

/** 모든 탭의 제목. 크기, 굵기, 높이, 여백을 여기서만 정한다. */
export function PageTitle({ children, action }: { children: string; action?: ReactNode }) {
  return <header className="page-title"><Heading level={1}>{children}</Heading>{action}</header>
}
