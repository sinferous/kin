// Kin: the brand mark (two overlapping circles with a lens), drawn inline so it follows the theme.
// tone "mark": first circle uses currentColor (ink on light, light on dark), second is cobalt.
// tone "tile": the app-icon look, for a cobalt tile (ink + ground circles).
import type { SVGProps } from 'react'

export const KIN_COBALT = '#2A4BD7'
export const KIN_INK = '#14181F'
export const KIN_GROUND = '#EEF1F6'
export const KIN_LENS = '#8FA3EE'

type KinMarkProps = SVGProps<SVGSVGElement> & { tone?: 'mark' | 'tile' }

export function KinMark({ tone = 'mark', ...props }: KinMarkProps): React.JSX.Element {
  const left = tone === 'tile' ? KIN_INK : 'currentColor'
  const right = tone === 'tile' ? KIN_GROUND : KIN_COBALT
  return (
    <svg viewBox="170 210 684 460" aria-hidden focusable="false" {...props}>
      <defs>
        <clipPath id="kin-mark-lens">
          <circle cx="400" cy="440" r="230" />
        </clipPath>
      </defs>
      <circle cx="400" cy="440" r="230" fill={left} />
      <circle cx="624" cy="440" r="230" fill={right} />
      <circle cx="624" cy="440" r="230" fill={KIN_LENS} clipPath="url(#kin-mark-lens)" />
    </svg>
  )
}
