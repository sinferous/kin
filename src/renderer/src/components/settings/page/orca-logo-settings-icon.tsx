import type { LucideProps } from 'lucide-react'
import { KinMark } from '@/kin/KinMark'
import { cn } from '@/lib/class-names'

// Kin: settings nav icon uses the Kin mark (name kept so upstream imports still resolve).
export function OrcaLogoSettingsIcon({ className }: LucideProps): React.JSX.Element {
  return <KinMark variant="lockup" className={cn('h-auto', className)} />
}
