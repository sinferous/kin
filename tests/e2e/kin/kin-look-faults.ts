// Kin: finds faults in the look of a screen that a person sees at once: text that is cut, outside its
// panel, on top of other text or too faint, and controls that something covers.
import type { Locator } from '@stablyai/playwright-test'

export function lookFaults(root: Locator): Promise<string[]> {
  return root.evaluate((panel) => {
    type Box = { left: number; top: number; right: number; bottom: number }
    const faults = new Set<string>()
    const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!
    const colour = (css: string): number[] => {
      pen.clearRect(0, 0, 1, 1)
      pen.fillStyle = css
      pen.fillRect(0, 0, 1, 1)
      const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data
      return [r, g, b, a / 255]
    }
    const over = (top: number[], under: number[]): number[] => [
      ...[0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])),
      1
    ]
    const light = (c: number[]): number => {
      const [r, g, b] = c.map((v) =>
        v / 255 <= 0.04045 ? v / 3294.6 : ((v / 255 + 0.055) / 1.055) ** 2.4
      )
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    /** What is behind the text; null when it is a picture. */
    const behind = (from: Element): number[] | null => {
      const layers: number[][] = []
      for (let el: Element | null = from; el; el = el.parentElement) {
        const style = getComputedStyle(el)
        if (style.backgroundImage !== 'none') {
          return null
        }
        const layer = colour(style.backgroundColor)
        if (layer[3] > 0) {
          layers.push(layer)
        }
        if (layer[3] === 1) {
          break
        }
      }
      return layers.toReversed().reduce((under, layer) => over(layer, under), [255, 255, 255, 1])
    }
    /** The part of an element that its scrolling lists show. */
    const seen = (el: Element, box: Box): Box | null => {
      let { left, top, right, bottom } = box
      for (let up = el.parentElement; up; up = up.parentElement) {
        const style = getComputedStyle(up)
        const edge = up.getBoundingClientRect()
        if (style.overflowX !== 'visible') {
          left = Math.max(left, edge.left)
          right = Math.min(right, edge.right)
        }
        if (style.overflowY !== 'visible') {
          top = Math.max(top, edge.top)
          bottom = Math.min(bottom, edge.bottom)
        }
      }
      right = Math.min(right, innerWidth)
      bottom = Math.min(bottom, innerHeight)
      return right - left > 1 && bottom - top > 1 ? { left, top, right, bottom } : null
    }
    const name = (el: Element): string =>
      `"${(el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || el.tagName).trim().slice(0, 50)}"`

    const edge = panel.getBoundingClientRect()
    const texts: { el: Element; box: Box }[] = []
    for (const el of [panel, ...panel.querySelectorAll('*')]) {
      const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent?.trim())
      const style = getComputedStyle(el)
      if (own.length === 0 || style.visibility === 'hidden' || el.closest('.sr-only')) {
        continue
      }
      const range = document.createRange()
      range.setStartBefore(own[0])
      range.setEndAfter(own.at(-1)!)
      const box = range.getBoundingClientRect()
      if (box.width < 2 || !seen(el, box)) {
        continue
      }
      if (
        style.textOverflow !== 'ellipsis' &&
        style.overflowX !== 'visible' &&
        el.scrollWidth > el.clientWidth + 1 &&
        style.overflowX !== 'auto'
      ) {
        faults.add(`cut: ${name(el)}`)
      }
      if (
        style.textOverflow !== 'ellipsis' &&
        (box.right > edge.right + 1 || box.left < edge.left - 1)
      ) {
        faults.add(`outside its panel: ${name(el)}`)
      }
      if (
        style.overflowY === 'hidden' &&
        style.webkitLineClamp === 'none' &&
        el.scrollHeight > el.clientHeight + 3
      ) {
        faults.add(`cut at the bottom: ${name(el)}`)
      }
      const under = behind(el)
      if (under && !el.closest(':disabled, [aria-disabled="true"], [aria-hidden="true"]')) {
        const [a, b] = [light(over(colour(style.color), under)), light(under)]
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
        const size = Number.parseFloat(style.fontSize)
        const large = size >= 24 || (size >= 18.6 && Number(style.fontWeight) >= 700)
        if (ratio < (large ? 3 : 4.5)) {
          faults.add(`faint (${ratio.toFixed(1)} to 1): ${name(el)}`)
        }
      }
      for (const line of range.getClientRects()) {
        const part = seen(el, line)
        if (part) {
          texts.push({ el, box: part })
        }
      }
    }
    texts.forEach((one, i) => {
      for (const two of texts.slice(i + 1)) {
        if (one.el.contains(two.el) || two.el.contains(one.el)) {
          continue
        }
        const wide = Math.min(one.box.right, two.box.right) - Math.max(one.box.left, two.box.left)
        const high = Math.min(one.box.bottom, two.box.bottom) - Math.max(one.box.top, two.box.top)
        if (wide > 2 && high > 4) {
          faults.add(`on top of each other: ${name(one.el)} and ${name(two.el)}`)
        }
      }
    })
    for (const el of panel.querySelectorAll('button, input, textarea, select, a[href]')) {
      const box = el.getBoundingClientRect()
      const part =
        box.width > 1 && getComputedStyle(el).pointerEvents !== 'none' ? seen(el, box) : null
      const [x, y] = [(box.left + box.right) / 2, (box.top + box.bottom) / 2]
      if (!part || x < part.left || x > part.right || y < part.top || y > part.bottom) {
        continue
      }
      const hit = document.elementFromPoint(x, y)
      if (hit && !el.contains(hit) && !hit.contains(el)) {
        faults.add(`covered: ${name(el)} by ${name(hit)}`)
      }
    }
    return [...faults]
  })
}
