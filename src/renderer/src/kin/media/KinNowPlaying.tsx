// Kin: now-playing block. Music shows its cover on a spinning disc; a video plays live on a
// mini TV (falls back to its thumbnail). Previous / play-pause / next and mute.
import { useEffect, useState } from 'react'
import { Pause, Play, SkipBack, SkipForward, Volume2, VolumeX } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { kinMediaAppLabel, sendKinMediaCommand, useKinMedia } from './use-kin-media'
import { useKinCoverLook, useKinVideoMirror } from './use-kin-video-mirror'

function formatTime(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

/** Windows reports position at its last update; move it on while playing. */
function useLivePosition(positionMs: number, updatedAt: number, playing: boolean): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!playing) {
      return
    }
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [playing])
  return playing ? positionMs + Math.max(0, now - updatedAt) : positionMs
}

function KinDisc({
  cover,
  spinning
}: {
  cover: string | null
  spinning: boolean
}): React.JSX.Element {
  return (
    <div className="kin-disc-wrap" aria-hidden>
      <div className={cn('kin-disc', spinning && 'is-spinning')}>
        {cover ? <img src={cover} alt="" /> : <div className="kin-cover-empty size-full" />}
        <i className="kin-disc-grooves" />
      </div>
      {/* Light stays still while the disc turns. */}
      <i className="kin-disc-sheen" />
      <i className="kin-disc-hole" />
    </div>
  )
}

function KinMiniTv({
  cover,
  title,
  playing
}: {
  cover: string | null
  title: string
  playing: boolean
}): React.JSX.Element {
  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null)
  const live = useKinVideoMirror(canvas, title, playing)
  useEffect(() => {
    if (!canvas) {
      return
    }
    const ratio = window.devicePixelRatio || 1
    canvas.width = Math.round(canvas.clientWidth * ratio)
    canvas.height = Math.round(canvas.clientHeight * ratio)
  }, [canvas])
  return (
    <div className="kin-tv" aria-hidden>
      <div className={cn('kin-tv-screen', !playing && 'is-paused')}>
        {cover ? <img src={cover} alt="" /> : null}
        <canvas ref={setCanvas} className={cn(live && playing && 'is-live')} />
        <i className="kin-tv-glare" />
      </div>
      <i className="kin-tv-stand" />
    </div>
  )
}

export function KinNowPlaying(): React.JSX.Element {
  const media = useKinMedia()
  const session = media.kind === 'session' ? media : null
  const playing = session?.status === 'Playing'
  const position = useLivePosition(session?.positionMs ?? 0, session?.updatedAt ?? 0, playing)
  const cover = useKinCoverLook(session?.coverDataUrl ?? null)

  if (!session) {
    return (
      <div className="kin-player">
        <div className="kin-label">Now playing</div>
        <div className="text-[13px] text-muted-foreground">
          {media.kind === 'unsupported'
            ? 'Media controls work on Windows only.'
            : 'Nothing playing. Play a song in Chrome or Spotify and it shows here.'}
        </div>
      </div>
    )
  }

  const duration = session.durationMs
  const shown = duration > 0 ? Math.min(position, duration) : position
  const progress = duration > 0 ? (shown / duration) * 100 : 0
  return (
    <div className="kin-player">
      <div className="kin-label">Now playing · {kinMediaAppLabel(session.app)}</div>
      {cover.isVideo ? (
        <KinMiniTv cover={cover.art} title={session.title} playing={playing} />
      ) : (
        <KinDisc cover={cover.art} spinning={playing} />
      )}
      <div className="mt-3 min-w-0 text-center">
        <div className="truncate text-[14px] font-semibold text-foreground" title={session.title}>
          {session.title || 'Untitled'}
        </div>
        <div className="truncate text-[12px] text-muted-foreground">{session.artist}</div>
      </div>
      {duration > 0 ? (
        <>
          <div className="kin-bar" aria-hidden>
            <i style={{ width: `${progress}%` }} />
          </div>
          <div className="flex justify-between text-[11px] text-muted-foreground tabular-nums">
            <span>{formatTime(shown)}</span>
            <span>{formatTime(duration)}</span>
          </div>
        </>
      ) : null}
      <div className="mt-2 flex items-center justify-between">
        <button
          type="button"
          className={cn('kin-ctrl', session.muted && 'is-on')}
          disabled={session.muted === null}
          aria-label={session.muted ? 'Unmute' : 'Mute'}
          title={
            session.muted === null
              ? 'Mute works while it plays'
              : `${session.muted ? 'Unmute' : 'Mute'} ${kinMediaAppLabel(session.app)}`
          }
          onClick={() => sendKinMediaCommand(session.muted ? 'unmute' : 'mute')}
        >
          {session.muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
        </button>
        <div className="flex items-center gap-5">
          <button
            type="button"
            className={cn('kin-ctrl', !session.canPrevious && 'opacity-40')}
            disabled={!session.canPrevious}
            aria-label="Previous"
            onClick={() => sendKinMediaCommand('previous')}
          >
            <SkipBack className="size-4" fill="currentColor" />
          </button>
          <button
            type="button"
            className="kin-ctrl-main"
            disabled={!session.canToggle}
            aria-label={playing ? 'Pause' : 'Play'}
            onClick={() => sendKinMediaCommand('toggle')}
          >
            {playing ? (
              <Pause className="size-4" fill="currentColor" />
            ) : (
              <Play className="size-4 translate-x-px" fill="currentColor" />
            )}
          </button>
          <button
            type="button"
            className={cn('kin-ctrl', !session.canNext && 'opacity-40')}
            disabled={!session.canNext}
            aria-label="Next"
            onClick={() => sendKinMediaCommand('next')}
          >
            <SkipForward className="size-4" fill="currentColor" />
          </button>
        </div>
        {/* Balances the mute button so play stays centered. */}
        <span className="size-8" aria-hidden />
      </div>
    </div>
  )
}
