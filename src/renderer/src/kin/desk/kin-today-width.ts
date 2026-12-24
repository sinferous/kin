// Kin: the round button of the floating terminal stays off the open Today column.

/** The width of .kin-today in kin-theme.css. */
const TODAY_WIDTH = 320
const BUTTON = 36
const GAP = 24
const MARGIN = 8

/** The place that the user chose, or the nearest place to the left of the column. */
export function besideKinToday<T extends { left: number }>(place: T, todayOpen: boolean): T {
  const most = Math.max(MARGIN, window.innerWidth - TODAY_WIDTH - BUTTON - GAP)
  return todayOpen && place.left > most ? { ...place, left: most } : place
}
