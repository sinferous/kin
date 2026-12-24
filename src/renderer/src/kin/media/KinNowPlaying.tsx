// Kin: now-playing block. Music shows its cover on a spinning disc, a video its thumbnail on a
// mini TV (live, when the video plays in a Kin Browser tab). Previous / play-pause / next and mute. While the Kin player is open, it shows instead.
import { useEffect, useRef, useState, type RefObject } from 'react'
import { Pause, Play, SkipBack, SkipForward, Tv, Volume2, VolumeX } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { kinMediaAppLabel, sendKinMediaCommand, useKinMedia } from './use-kin-media'
import { useKinCoverLook } from './kin-cover-look'
import { useKinTvMirror } from './use-kin-tv-mirror'
import { isKinOwnMediaApp } from '../../../../shared/kin/kin-tv-geometry'
import { openKinPlayer, useKinPlayer } from '../player/kin-player'
import { KinPlayerAddress, KinPlayerBlock } from '../player/KinPlayerBlock'
import { KinSectionHead, useKinFolded } from '../desk/KinSectionHead'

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
  spinning,
  small = false
}: {
  cover: string | null
  spinning: boolean
  /** The 44 px disc of the compact music row. */
  small?: boolean
}): React.JSX.Element {
  return (
    <div className={cn('kin-disc-wrap', small && 'is-small')} aria-hidden>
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
  playing,
  live,
  canvasRef
}: {
  cover: string | null
  playing: boolean
  /** The canvas shows the Browser tab's video; the thumbnail waits underneath. */
  live: boolean
  canvasRef: RefObject<HTMLCanvasElement | null>
}): React.JSX.Element {
  return (
    <div className="kin-tv" aria-hidden>
      <div className={cn('kin-tv-screen', !playing && 'is-paused')}>
        {cover && !live ? <img src={cover} alt="" /> : null}
        <canvas ref={canvasRef} className={cn('kin-tv-live', live && 'is-live')} />
        <i className="kin-tv-glare" />
      </div>
      <i className="kin-tv-stand" />
    </div>
  )
}

function KinOpenPlayerButton(): React.JSX.Element {
  return (
    <button
      type="button"
      className="kin-icon-btn -my-2 -mr-2"
      aria-label="Open the player"
      title="Open the player"
      onClick={() => void openKinPlayer('')}
    >
      <Tv className="size-4" />
    </button>
  )
}

export function KinNowPlaying(): React.JSX.Element {
  const player = useKinPlayer()
  return player.open ? <KinPlayerBlock /> : <KinSessionPlaying />
}

function KinSessionPlaying(): React.JSX.Element {
  const media = useKinMedia()
  const session = media.kind === 'session' ? media : null
  const playing = session?.status === 'Playing'
  const position = useLivePosition(session?.positionMs ?? 0, session?.updatedAt ?? 0, playing)
  const cover = useKinCoverLook(session?.coverDataUrl ?? null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  // Main only reports Kin's own Browser pages, so the mirror can always listen; it does not rely
  // on Windows' media session, which can miss a page or name it oddly.
  const mirror = useKinTvMirror(true, canvasRef)
  const ownSession = session !== null && isKinOwnMediaApp(session.app)
  // Chrome or Spotify playing: their thumbnail, not a Kin page's picture.
  const live = mirror.live && (session === null || ownSession)
  const folded = useKinFolded('media')
  const appLabel = session ? kinMediaAppLabel(session.app) : mirror.target ? 'Kin' : ''
  const head = (
    <KinSectionHead id="media" label={appLabel ? `Now playing · ${appLabel}` : 'Now playing'}>
      <KinOpenPlayerButton />
    </KinSectionHead>
  )
  if (folded) {
    return <div className="kin-player">{head}</div>
  }

  if (!session && mirror.target) {
    return (
      <div className="kin-player">
        {head}
        <KinMiniTv cover={null} playing live={live} canvasRef={canvasRef} />
        <div className="mt-3 min-w-0 text-center">
          <div
            className="truncate text-[14px] font-semibold text-foreground"
            title={mirror.target.title}
          >
            {mirror.target.title || 'Untitled'}
          </div>
        </div>
      </div>
    )
  }

  if (!session) {
    return (
      <div className="kin-player">
        {head}
        <div className="kin-empty mb-3">
          {media.kind === 'unsupported'
            ? 'Kin Notch shows what is playing on this computer.'
            : 'Nothing playing.'}
        </div>
        <KinPlayerAddress />
      </div>
    )
  }

  const duration = session.durationMs
  const shown = duration > 0 ? Math.min(position, duration) : position
  const progress = duration > 0 ? (shown / duration) * 100 : 0
  return (
    <div className="kin-player">
      {head}
      {cover.isVideo || live ? (
        <>
          <KinMiniTv cover={cover.art} playing={playing} live={live} canvasRef={canvasRef} />
          <div className="mt-3 min-w-0 text-center">
            <div
              className="truncate text-[14px] font-semibold text-foreground"
              title={session.title}
            >
              {session.title || 'Untitled'}
            </div>
            <div className="truncate text-[12px] text-muted-foreground">{session.artist}</div>
          </div>
        </>
      ) : (
        // Music: a compact row with a small spinning disc, title and artist.
        <div className="kin-mini">
          <KinDisc cover={cover.art} spinning={playing} small />
          <div className="min-w-0">
            <div
              className="truncate text-[13px] font-semibold text-foreground"
              title={session.title}
            >
              {session.title || 'Untitled'}
            </div>
            <div className="truncate text-[12px] text-muted-foreground">{session.artist}</div>
          </div>
        </div>
      )}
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
