// Kin review tray: one design or video. A click shows a picture at its real size.
import { useEffect, useState } from 'react'
import { Film } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { isKinReviewVideo, kinFileName } from '../../../../shared/kin/kin-review'

type Media = { file: string; url: string | null }

/** `null` while it loads; `url: null` when the file is gone. */
function useMediaUrl(file: string): Media | null {
  const [media, setMedia] = useState<Media | null>(null)
  useEffect(() => {
    let live = true
    window.api.fs
      .readFile({ filePath: file, access: { kind: 'user-file' }, rangePreview: true })
      .then((content) => content.mediaUrl ?? null)
      .catch(() => null)
      .then((url) => {
        if (live) {
          setMedia({ file, url })
        }
      })
    return () => {
      live = false
    }
  }, [file])
  return media?.file === file ? media : null
}

export function KinReviewMedia(props: { file: string }): React.JSX.Element {
  const { file } = props
  const media = useMediaUrl(file)
  const [actual, setActual] = useState(false)
  if (!media) {
    return <div className="kin-review-stage" aria-busy="true" />
  }
  if (!media.url) {
    return (
      <div className="kin-review-stage">
        <p className="kin-review-gone">This file was moved or deleted.</p>
      </div>
    )
  }
  if (isKinReviewVideo(file)) {
    return (
      <div className="kin-review-stage">
        <video src={media.url} controls loop aria-label={kinFileName(file)} />
      </div>
    )
  }
  return (
    <div className={cn('kin-review-stage', actual && 'is-actual')}>
      <button
        type="button"
        aria-label={actual ? 'Fit to the window' : 'Show at real size'}
        onClick={() => setActual(!actual)}
      >
        <img src={media.url} alt={kinFileName(file)} draggable={false} />
      </button>
    </div>
  )
}

export function KinReviewThumb(props: {
  file: string
  active: boolean
  corrected: boolean
  onClick: () => void
}): React.JSX.Element {
  const { file } = props
  const video = isKinReviewVideo(file)
  return (
    <button
      type="button"
      className={cn('kin-review-thumb', props.corrected && 'is-corrected')}
      aria-label={props.corrected ? `${kinFileName(file)}, has a correction` : kinFileName(file)}
      aria-pressed={props.active}
      onClick={props.onClick}
    >
      {video ? <Film className="size-5" /> : <ThumbImage file={file} />}
    </button>
  )
}

function ThumbImage(props: { file: string }): React.JSX.Element | null {
  const media = useMediaUrl(props.file)
  return media?.url ? <img src={media.url} alt="" draggable={false} /> : null
}
