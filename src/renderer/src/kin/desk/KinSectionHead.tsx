// Kin: one header style for every Today section. The label folds the section; actions sit right.
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { useKinDeskStore, type KinSectionId } from './kin-desk-store'

export function useKinFolded(id: KinSectionId): boolean {
  return useKinDeskStore((s) => s.folded[id] === true)
}

export function KinSectionHead(props: {
  id: KinSectionId
  label: React.ReactNode
  children?: React.ReactNode
}): React.JSX.Element {
  const folded = useKinFolded(props.id)
  const toggle = useKinDeskStore((s) => s.toggleFolded)
  return (
    <div className="kin-section-head">
      <button
        type="button"
        className="kin-section-toggle"
        aria-expanded={!folded}
        onClick={() => toggle(props.id)}
      >
        <ChevronDown className={cn('kin-section-chevron', folded && 'is-folded')} />
        <span className="truncate">{props.label}</span>
      </button>
      {props.children ? <div className="kin-section-actions">{props.children}</div> : null}
    </div>
  )
}
