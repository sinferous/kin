// Kin player block: the mini TV in the Today column. Only the video shows on the screen; searches
// list their videos under it. The page itself lives in kin-player.ts and is laid over the screen.
import { useCallback, useState } from 'react'
import { Maximize2, Pause, Play, Search, Volume2, VolumeX, X } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { kinVideoThumbnail } from '../../../../shared/kin/kin-player-types'
import {
  clearKinPlayerResults,
  closeKinPlayer,
  expandKinPlayer,
  muteKinPlayer,
  openKinPlayer,
  playKinResult,
  toggleKinPlayer,
  useKinPlayer,
  type KinPlayerState
} from './kin-player'
import { setKinPlayerSlot } from './kin-player-host'

/** Search YouTube or paste a video link. Empty input reopens the last video. */
export function KinPlayerAddress(): React.JSX.Element {
  const [draft, setDraft] = useState('')
  return (
    <form
      className="kin-player-address"
      onSubmit={(event) => {
        event.preventDefault()
        void openKinPlayer(draft)
        setDraft('')
      }}
    >
      <Search className="size-3.5 shrink-0" aria-hidden />
      <input
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder="Search YouTube or paste a link"
        aria-label="Search YouTube or paste a link"
        spellCheck={false}
      />
    </form>
  )
}

function videoIdOf(url: string | null): string | null {
  return url ? new URL(url).searchParams.get('v') : null
}

function KinPlayerResults({ player }: { player: KinPlayerState }): React.JSX.Element | null {
  if (!player.query) {
    return null
  }
  const current = videoIdOf(player.video)
  return (
    <div className="kin-results">
      <div className="kin-label mb-1 flex items-center justify-between gap-2">
        <span className="truncate">Results for “{player.query}”</span>
        <button
          type="button"
          className="kin-icon-btn -my-2 -mr-2 shrink-0"
          aria-label="Clear results"
          title="Clear results"
          onClick={clearKinPlayerResults}
        >
          <X className="size-3.5" />
        </button>
      </div>
      {player.searching ? <div className="kin-results-note">Searching…</div> : null}
      {player.searchError ? <div className="kin-results-note">{player.searchError}</div> : null}
      {!player.searching && player.results
        ? player.results.map((result) => (
            <button
              key={result.id}
              type="button"
              className={cn('kin-result', result.id === current && 'is-current')}
              title={result.title}
              onClick={() => playKinResult(result.id)}
            >
              <img src={kinVideoThumbnail(result.id)} alt="" loading="lazy" />
              <span className="min-w-0">
                <span className="kin-result-title">{result.title}</span>
                <span className="kin-result-meta">
                  {result.channel}
                  {result.live ? ' · Live' : result.length ? ` · ${result.length}` : ''}
                </span>
              </span>
            </button>
          ))
        : null}
    </div>
  )
}

export function KinPlayerBlock(): React.JSX.Element {
  const player = useKinPlayer()
  const slotRef = useCallback((element: HTMLDivElement | null) => setKinPlayerSlot(element), [])
  const hasVideo = player.video !== null
  return (
    <div className="kin-player">
      <div className="kin-label flex items-center justify-between">
        <span>Player</span>
        <span className="-my-2 -mr-2 flex">
          <button
            type="button"
            className="kin-icon-btn"
            aria-label="Open in a Browser pane"
            title="Open in a Browser pane"
            onClick={() => void expandKinPlayer()}
          >
            <Maximize2 className="size-3.5" />
          </button>
          <button
            type="button"
            className="kin-icon-btn"
            aria-label="Close player"
            title="Close player"
            onClick={closeKinPlayer}
          >
            <X className="size-4" />
          </button>
        </span>
      </div>
      <KinPlayerAddress />
      <div className="kin-tv">
        <div ref={slotRef} className="kin-tv-screen">
          <div className="kin-tv-note">
            {player.error ?? (hasVideo ? '' : 'Search, then pick a video')}
          </div>
        </div>
        <i className="kin-tv-stand" />
      </div>
      <div className="mt-3 flex items-center gap-3">
        <button
          type="button"
          className={cn('kin-ctrl', player.muted && 'is-on')}
          disabled={!hasVideo}
          aria-label={player.muted ? 'Unmute' : 'Mute'}
          title={player.muted ? 'Unmute' : 'Mute'}
          onClick={() => muteKinPlayer(!player.muted)}
        >
          {player.muted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}
        </button>
        <div className="min-w-0 flex-1 truncate text-[13px] text-foreground" title={player.title}>
          {player.title || (player.loading ? 'Loading…' : '')}
        </div>
        <button
          type="button"
          className="kin-ctrl-main"
          disabled={!hasVideo}
          aria-label={player.playing ? 'Pause' : 'Play'}
          onClick={toggleKinPlayer}
        >
          {player.playing ? (
            <Pause className="size-4" fill="currentColor" />
          ) : (
            <Play className="size-4 translate-x-px" fill="currentColor" />
          )}
        </button>
      </div>
      <KinPlayerResults player={player} />
    </div>
  )
}
