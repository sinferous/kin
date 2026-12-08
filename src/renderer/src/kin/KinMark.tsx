// Kin: the brand mark, a split leaf chevron, with the KIN wordmark as the lockup. Traced from the
// user's logo (2026-12-07). Paths are drawn in currentColor, so the mark follows the theme.
// variant "mark": the leaf mark only. variant "lockup": the mark plus the KIN wordmark.
// tone "tile": the mark in the ground colour on an ink tile (app-icon look).
import type { SVGProps } from 'react'

export const KIN_INK = '#14181F'
export const KIN_GROUND = '#F4F2EE'

const MARK_D =
  'M521.0 632.9 C510.7 630.6 493.3 622.2 484.0 615.1 C480.4 612.4 462.6 594.9 444.5 576.3 C409.4 540.4 406.8 537.0 403.5 524.5 C402.7 521.1 402.4 518.2 402.9 517.7 C403.4 517.2 427.4 517.0 456.6 517.2 C507.4 517.6 509.8 517.7 517.5 519.8 C527.1 522.5 540.1 528.5 547.8 534.0 C552.7 537.4 590.1 574.8 635.4 621.8 L648.2 635.0 L588.9 634.9 C534.2 634.8 528.8 634.7 521.0 632.9 Z M403.8 506.3 C402.5 506.0 402.2 505.2 402.7 502.7 C403.8 496.5 407.0 488.5 410.4 483.5 C415.9 475.5 480.4 411.0 488.5 405.5 C497.8 399.1 509.9 393.5 520.1 390.8 C528.2 388.7 530.5 388.6 588.2 388.3 C621.1 388.1 648.0 388.2 648.0 388.7 C648.0 389.1 634.1 403.4 617.1 420.5 C600.2 437.5 580.6 457.6 573.7 465.0 C566.8 472.5 558.7 480.6 555.8 483.1 C538.9 497.6 523.6 504.3 503.3 506.0 C491.8 506.9 407.2 507.2 403.8 506.3 Z'
const WORD_D =
  'M720.0 512.5 L720.0 452.0 L731.0 452.0 L742.0 452.0 L742.2 480.2 C742.2 495.8 742.3 509.1 742.3 509.8 C742.2 510.4 742.4 511.0 742.7 511.0 C742.9 511.0 750.4 505.1 759.3 497.8 C775.5 484.6 781.4 479.8 803.1 461.8 C809.7 456.3 815.7 452.1 817.1 452.0 C818.4 451.9 825.1 451.8 832.0 451.9 L844.5 452.0 L840.0 455.8 C837.6 457.8 831.7 462.8 827.0 466.9 C822.3 470.9 809.6 481.7 798.7 490.8 C779.9 506.5 779.0 507.4 780.7 509.0 C781.7 510.0 794.2 521.9 808.5 535.6 C822.9 549.3 837.4 563.1 840.8 566.3 C844.2 569.5 847.0 572.3 847.0 572.6 C847.0 572.8 840.6 573.0 832.8 573.0 L818.5 573.0 L791.0 547.0 C775.7 532.5 763.0 521.2 762.3 521.5 C761.6 521.7 756.7 525.4 751.5 529.7 L742.0 537.4 L742.0 555.2 L742.0 573.0 L731.0 573.0 L720.0 573.0 L720.0 512.5 Z M912.7 569.3 C912.0 564.5 912.3 453.3 913.0 452.7 C913.3 452.4 918.2 452.1 924.0 451.9 L934.5 451.5 L934.5 512.0 L934.5 572.5 L923.8 572.8 L913.2 573.1 L912.7 569.3 Z M1010.2 512.5 L1010.5 451.9 L1020.0 451.7 L1029.5 451.4 L1058.0 480.4 C1073.6 496.4 1092.7 515.9 1100.4 523.8 C1108.1 531.6 1114.8 538.0 1115.2 538.0 C1115.6 538.0 1116.0 518.6 1116.0 495.0 L1116.0 452.0 L1126.5 452.0 L1137.0 452.0 L1137.0 512.5 L1137.0 573.0 L1127.2 572.9 L1117.5 572.8 L1102.1 556.7 C1093.6 547.8 1074.5 528.2 1059.6 513.2 L1032.5 485.9 L1032.2 529.4 L1032.0 573.0 L1021.0 573.0 L1010.0 573.0 L1010.2 512.5 Z'

type KinMarkProps = SVGProps<SVGSVGElement> & {
  tone?: 'mark' | 'tile'
  variant?: 'mark' | 'lockup'
}

export function KinMark({
  tone = 'mark',
  variant = 'mark',
  ...props
}: KinMarkProps): React.JSX.Element {
  if (tone === 'tile') {
    return (
      <svg viewBox="0 0 1024 1024" aria-hidden focusable="false" {...props}>
        <rect width="1024" height="1024" rx="224" fill={KIN_INK} />
        <svg x="232" y="232" width="560" height="560" viewBox="400 385 252 252">
          <path fill={KIN_GROUND} fillRule="evenodd" d={MARK_D} />
        </svg>
      </svg>
    )
  }
  if (variant === 'lockup') {
    return (
      <svg viewBox="398 385 742 255" aria-hidden focusable="false" {...props}>
        <g fill="currentColor">
          <path fillRule="evenodd" d={MARK_D} />
          <path fillRule="evenodd" d={WORD_D} />
        </g>
      </svg>
    )
  }
  return (
    <svg viewBox="400 385 252 252" aria-hidden focusable="false" {...props}>
      <path fill="currentColor" fillRule="evenodd" d={MARK_D} />
    </svg>
  )
}
