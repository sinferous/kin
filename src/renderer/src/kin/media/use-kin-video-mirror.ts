// Kin mini TV: a live, muted picture of the window that plays the video (e.g. YouTube in Chrome),
// cropped to the part that moves, which is the video. Runs only while the video plays and the
// player is on screen; everything stays on this PC.
import { useEffect, useState } from 'react'

const FPS = 15
const SAMPLE_W = 96
const SAMPLE_H = 54
const SAMPLE_MS = 500
/** A pixel counts as moving when its brightness changes by more than this (0-255). */
const MOTION_THRESHOLD = 18
/** Motion boxes from the last few samples are joined, so a still moment does not shrink the crop. */
const SAMPLE_HISTORY = 8
const RETRY_MS = 8000

type Box = { x0: number; y0: number; x1: number; y1: number }

function motionBox(previous: Uint8Array, current: Uint8Array): Box | null {
  let x0 = SAMPLE_W
  let y0 = SAMPLE_H
  let x1 = -1
  let y1 = -1
  let moving = 0
  for (let y = 0; y < SAMPLE_H; y++) {
    for (let x = 0; x < SAMPLE_W; x++) {
      const i = y * SAMPLE_W + x
      if (Math.abs(current[i] - previous[i]) > MOTION_THRESHOLD) {
        moving++
        if (x < x0) {
          x0 = x
        }
        if (y < y0) {
          y0 = y
        }
        if (x > x1) {
          x1 = x
        }
        if (y > y1) {
          y1 = y
        }
      }
    }
  }
  // A cursor or a ticking clock is not a video.
  return moving >= 12 ? { x0, y0, x1, y1 } : null
}

function union(boxes: readonly Box[]): Box | null {
  if (boxes.length === 0) {
    return null
  }
  return boxes.reduce((a, b) => ({
    x0: Math.min(a.x0, b.x0),
    y0: Math.min(a.y0, b.y0),
    x1: Math.max(a.x1, b.x1),
    y1: Math.max(a.y1, b.y1)
  }))
}

/** Draws the live video into `canvas`. Returns true while a picture is showing. */
export function useKinVideoMirror(
  canvas: HTMLCanvasElement | null,
  title: string,
  active: boolean
): boolean {
  const [live, setLive] = useState(false)

  useEffect(() => {
    const api = window.api?.kin?.media
    if (!active || !canvas || !title || !api?.findVideoWindow) {
      setLive(false)
      return
    }
    let stopped = false
    let stream: MediaStream | null = null
    let retry: number | undefined
    let drawTimer: number | undefined
    let sampleTimer: number | undefined
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true

    const sample = document.createElement('canvas')
    sample.width = SAMPLE_W
    sample.height = SAMPLE_H
    const sampleCtx = sample.getContext('2d', { willReadFrequently: true })
    const ctx = canvas.getContext('2d')
    let previous: Uint8Array | null = null
    const history: Box[] = []
    let crop: Box | null = null

    const takeSample = (): void => {
      if (!sampleCtx || video.videoWidth === 0) {
        return
      }
      sampleCtx.drawImage(video, 0, 0, SAMPLE_W, SAMPLE_H)
      const rgba = sampleCtx.getImageData(0, 0, SAMPLE_W, SAMPLE_H).data
      const gray = new Uint8Array(SAMPLE_W * SAMPLE_H)
      for (let i = 0; i < gray.length; i++) {
        gray[i] = (rgba[i * 4] * 3 + rgba[i * 4 + 1] * 6 + rgba[i * 4 + 2]) / 10
      }
      if (previous) {
        const box = motionBox(previous, gray)
        if (box) {
          history.push(box)
          if (history.length > SAMPLE_HISTORY) {
            history.shift()
          }
          const joined = union(history)
          const area = joined ? (joined.x1 - joined.x0 + 1) * (joined.y1 - joined.y0 + 1) : 0
          if (joined && area >= SAMPLE_W * SAMPLE_H * 0.04) {
            crop = joined
          }
        }
      }
      previous = gray
    }

    const draw = (): void => {
      if (!ctx || !crop || video.videoWidth === 0) {
        return
      }
      const sx = (crop.x0 / SAMPLE_W) * video.videoWidth
      const sy = (crop.y0 / SAMPLE_H) * video.videoHeight
      const sw = ((crop.x1 - crop.x0 + 1) / SAMPLE_W) * video.videoWidth
      const sh = ((crop.y1 - crop.y0 + 1) / SAMPLE_H) * video.videoHeight
      // Fill the screen, keeping the video's shape (cover).
      const scale = Math.max(canvas.width / sw, canvas.height / sh)
      const dw = sw * scale
      const dh = sh * scale
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(
        video,
        sx,
        sy,
        sw,
        sh,
        (canvas.width - dw) / 2,
        (canvas.height - dh) / 2,
        dw,
        dh
      )
      setLive(true)
    }

    const start = async (): Promise<void> => {
      const found = await api.findVideoWindow(title).catch(() => false)
      if (stopped) {
        return
      }
      if (!found) {
        retry = window.setTimeout(() => void start(), RETRY_MS)
        return
      }
      try {
        // Main answers this with the window it just found (see kin-media-service).
        stream = await navigator.mediaDevices.getDisplayMedia({
          audio: false,
          video: { frameRate: { max: FPS }, width: { max: 1280 }, height: { max: 800 } }
        })
      } catch {
        retry = window.setTimeout(() => void start(), RETRY_MS)
        return
      }
      if (stopped) {
        stream.getTracks().forEach((track) => track.stop())
        return
      }
      // The window closed: look for it again.
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        if (!stopped) {
          setLive(false)
          crop = null
          history.length = 0
          previous = null
          retry = window.setTimeout(() => void start(), RETRY_MS)
        }
      })
      video.srcObject = stream
      await video.play().catch(() => {})
      sampleTimer = window.setInterval(takeSample, SAMPLE_MS)
      drawTimer = window.setInterval(draw, 1000 / FPS)
    }

    void start()
    return () => {
      stopped = true
      window.clearTimeout(retry)
      window.clearInterval(sampleTimer)
      window.clearInterval(drawTimer)
      stream?.getTracks().forEach((track) => track.stop())
      video.srcObject = null
      setLive(false)
    }
  }, [active, canvas, title])

  return live
}

export type KinCoverLook = { isVideo: boolean; art: string | null }

/** Luminance spread of a vertical strip; a plain bar is near 0. */
function stripSpread(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  x0: number,
  x1: number
): number {
  let sum = 0
  let sumSq = 0
  let n = 0
  for (let y = 0; y < height; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * width + x) * 4
      const lum = (data[i] * 3 + data[i + 1] * 6 + data[i + 2]) / 10
      sum += lum
      sumSq += lum * lum
      n++
    }
  }
  if (n === 0) {
    return 0
  }
  const mean = sum / n
  return Math.sqrt(Math.max(0, sumSq / n - mean * mean))
}

/**
 * Music or video, from the cover: a wide cover is a video thumbnail (mini TV), except a square
 * album cover with plain bars on both sides (YouTube "Topic" songs), which is music; its art is
 * cropped to the square for the disc.
 */
export function useKinCoverLook(dataUrl: string | null): KinCoverLook {
  const [look, setLook] = useState<KinCoverLook>({ isVideo: false, art: dataUrl })
  useEffect(() => {
    if (!dataUrl) {
      setLook({ isVideo: false, art: null })
      return
    }
    setLook({ isVideo: false, art: dataUrl })
    const image = new Image()
    image.onload = () => {
      const w = image.naturalWidth
      const h = image.naturalHeight
      if (w / Math.max(1, h) <= 1.25) {
        setLook({ isVideo: false, art: dataUrl })
        return
      }
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d', { willReadFrequently: true })
      if (!ctx) {
        setLook({ isVideo: true, art: dataUrl })
        return
      }
      ctx.drawImage(image, 0, 0)
      const data = ctx.getImageData(0, 0, w, h).data
      const bar = Math.floor(((w - h) / 2) * 0.8)
      const plainBars =
        bar >= 4 && stripSpread(data, w, h, 0, bar) < 10 && stripSpread(data, w, h, w - bar, w) < 10
      if (!plainBars) {
        setLook({ isVideo: true, art: dataUrl })
        return
      }
      const square = document.createElement('canvas')
      square.width = h
      square.height = h
      square.getContext('2d')?.drawImage(image, (w - h) / 2, 0, h, h, 0, 0, h, h)
      setLook({ isVideo: false, art: square.toDataURL('image/png') })
    }
    image.src = dataUrl
    return () => {
      image.onload = null
    }
  }, [dataUrl])
  return look
}
