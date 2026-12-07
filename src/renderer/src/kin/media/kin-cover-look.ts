// Kin: reads a media cover. Wide art is a video (shown in the TV frame); square art, or square
// art with plain side bars (YouTube "Topic" songs), is music on the disc, cropped to the square.
import { useEffect, useState } from 'react'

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
