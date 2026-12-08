// Kin: draws the video playing in a Kin Browser tab onto the mini TV's canvas.
// Main finds the page and copies the video's box as JPEG frames (kin-tv-mirror.ts); each frame is
// drawn here, cropped to fill the screen. The sound stays in the tab.
import { useEffect, useState, type RefObject } from 'react'
import type { KinTvTarget } from '../../../../shared/kin/kin-tv-types'
import { kinTvCoverRect } from '../../../../shared/kin/kin-tv-geometry'

/** No frame for this long: the video stopped or the page went away; show the thumbnail again. */
const STALE_MS = 1500

export type KinTvMirror = {
  /** The canvas shows live video. */
  live: boolean
  /** The page the TV follows, when a Kin page plays a video. */
  target: KinTvTarget | null
}

function useDocumentVisible(): boolean {
  const [visible, setVisible] = useState(() => !document.hidden)
  useEffect(() => {
    const onChange = (): void => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', onChange)
    return () => document.removeEventListener('visibilitychange', onChange)
  }, [])
  return visible
}

export function useKinTvMirror(
  enabled: boolean,
  canvasRef: RefObject<HTMLCanvasElement | null>
): KinTvMirror {
  const visible = useDocumentVisible()
  const [live, setLive] = useState(false)
  const [target, setTarget] = useState<KinTvTarget | null>(null)
  const active = enabled && visible

  useEffect(() => {
    const api = window.api?.kin?.tv
    if (!active || !api) {
      setLive(false)
      setTarget(null)
      return
    }
    let disposed = false
    let followed: number | null = null
    let lastFrameAt = 0
    let drawing = false
    let pending: Uint8Array | null = null

    const draw = async (jpeg: Uint8Array): Promise<void> => {
      drawing = true
      try {
        const bitmap = await createImageBitmap(
          new Blob([jpeg as Uint8Array<ArrayBuffer>], { type: 'image/jpeg' })
        )
        const canvas = canvasRef.current
        if (!disposed && canvas) {
          const ratio = window.devicePixelRatio || 1
          const width = Math.max(1, Math.round(canvas.clientWidth * ratio))
          const height = Math.max(1, Math.round(canvas.clientHeight * ratio))
          if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width
            canvas.height = height
          }
          const crop = kinTvCoverRect(
            { x: 0, y: 0, width: bitmap.width, height: bitmap.height },
            { width, height }
          )
          canvas
            .getContext('2d')
            ?.drawImage(bitmap, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height)
        }
        bitmap.close()
        if (!disposed) {
          lastFrameAt = Date.now()
          setLive(true)
        }
      } catch {
        // A broken frame: the next one comes within a tenth of a second.
      } finally {
        drawing = false
      }
      // Draw only the newest frame that came in meanwhile; older ones are dropped.
      const next = pending
      pending = null
      if (next && !disposed) {
        void draw(next)
      }
    }

    const stopFrames = api.onFrame((frame) => {
      if (frame.guestId !== followed) {
        return
      }
      if (drawing) {
        pending = frame.jpeg
        return
      }
      void draw(frame.jpeg)
    })
    const stopUpdates = api.onUpdate((next) => {
      followed = next?.guestId ?? null
      setTarget(next)
      if (!next) {
        setLive(false)
      }
    })
    const staleTimer = window.setInterval(() => {
      if (lastFrameAt && Date.now() - lastFrameAt > STALE_MS) {
        lastFrameAt = 0
        setLive(false)
      }
    }, 500)
    void api.watch()

    return () => {
      disposed = true
      window.clearInterval(staleTimer)
      stopFrames()
      stopUpdates()
      void api.unwatch()
      setLive(false)
      setTarget(null)
    }
  }, [active, canvasRef])

  return { live, target }
}
