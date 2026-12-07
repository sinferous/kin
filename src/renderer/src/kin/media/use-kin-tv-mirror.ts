// Kin: draws the video playing in a Kin Browser tab onto the mini TV's canvas.
// Main finds the page and the video's box (kin-tv-mirror.ts); here a tab-capture stream of that page
// (picture only, the sound stays in the tab) is cropped to the box on every animation frame.
import { useEffect, useState, type RefObject } from 'react'
import type { KinTvTarget } from '../../../../shared/kin/kin-tv-types'
import { kinTvCoverRect, kinTvSourceRect } from '../../../../shared/kin/kin-tv-geometry'

/** Tab capture size cap: enough for a sharp crop of the video, small enough to stay cheap. */
const MAX_WIDTH = 1280
const MAX_HEIGHT = 800
const MAX_FPS = 30

function useDocumentVisible(): boolean {
  const [visible, setVisible] = useState(() => !document.hidden)
  useEffect(() => {
    const onChange = (): void => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])
  return visible
}

/** True while the canvas shows live video; false means show the thumbnail. */
export function useKinTvMirror(
  enabled: boolean,
  canvasRef: RefObject<HTMLCanvasElement | null>
): boolean {
  const visible = useDocumentVisible()
  const [live, setLive] = useState(false)
  const active = enabled && visible

  useEffect(() => {
    const api = window.api?.kin?.tv
    if (!active || !api || !navigator.mediaDevices?.getUserMedia) {
      setLive(false)
      return
    }
    let disposed = false
    let target: KinTvTarget | null = null
    let stream: MediaStream | null = null
    /** The guest the stream belongs to (also while getUserMedia is pending). */
    let streamGuestId: number | null = null
    let frame = 0
    let shown = false
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true

    const show = (next: boolean): void => {
      if (shown !== next) {
        shown = next
        setLive(next)
      }
    }
    const stopStream = (): void => {
      for (const track of stream?.getTracks() ?? []) {
        track.stop()
      }
      stream = null
      streamGuestId = null
      video.srcObject = null
    }
    const connect = async (next: KinTvTarget): Promise<void> => {
      stopStream()
      streamGuestId = next.guestId
      try {
        // Chromium's tab capture: the legacy "mandatory" form is the only one that takes a tab source.
        const constraints = {
          audio: false,
          video: {
            mandatory: {
              chromeMediaSource: 'tab',
              chromeMediaSourceId: next.sourceId,
              maxWidth: MAX_WIDTH,
              maxHeight: MAX_HEIGHT,
              maxFrameRate: MAX_FPS
            }
          }
        } as unknown as MediaStreamConstraints
        const got = await navigator.mediaDevices.getUserMedia(constraints)
        if (disposed || streamGuestId !== next.guestId) {
          for (const track of got.getTracks()) {
            track.stop()
          }
          return
        }
        stream = got
        // The page closed or navigated away: drop the stream so the next update reconnects.
        for (const track of got.getVideoTracks()) {
          track.addEventListener('ended', () => {
            if (stream === got) {
              stopStream()
            }
          })
        }
        video.srcObject = got
        await video.play().catch(() => {})
      } catch {
        // Refused or the id expired: the next update brings a new id and tries again.
        if (streamGuestId === next.guestId) {
          streamGuestId = null
        }
      }
    }

    const draw = (): void => {
      frame = requestAnimationFrame(draw)
      const canvas = canvasRef.current
      if (!target || !stream || video.readyState < 2 || video.videoWidth === 0) {
        show(false)
        return
      }
      const source = kinTvSourceRect(
        { width: video.videoWidth, height: video.videoHeight },
        target.viewport,
        target.box
      )
      if (!source) {
        show(false)
        return
      }
      show(true)
      if (!canvas) {
        return
      }
      const ratio = window.devicePixelRatio || 1
      const width = Math.max(1, Math.round(canvas.clientWidth * ratio))
      const height = Math.max(1, Math.round(canvas.clientHeight * ratio))
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      const crop = kinTvCoverRect(source, { width, height })
      canvas
        .getContext('2d')
        ?.drawImage(video, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height)
    }

    const stopUpdates = api.onUpdate((next) => {
      target = next
      if (!next) {
        stopStream()
        return
      }
      if (streamGuestId !== next.guestId) {
        void connect(next)
      }
    })
    void api.watch()
    frame = requestAnimationFrame(draw)

    return () => {
      disposed = true
      cancelAnimationFrame(frame)
      stopUpdates()
      void api.unwatch()
      stopStream()
      setLive(false)
    }
  }, [active, canvasRef])

  return live
}
