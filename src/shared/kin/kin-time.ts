// Kin: one 12-hour clock format for the whole app ("5:21 PM").

export function kinClockParts(at: number | Date): { time: string; period: 'AM' | 'PM' } {
  const date = typeof at === 'number' ? new Date(at) : at
  const hours = date.getHours()
  const hour12 = hours % 12 === 0 ? 12 : hours % 12
  return {
    time: `${hour12}:${String(date.getMinutes()).padStart(2, '0')}`,
    period: hours < 12 ? 'AM' : 'PM'
  }
}

/** The local day as "2026-12-24", as Google and date fields write it. */
export function kinDateText(at: number): string {
  const date = new Date(at)
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

export function formatKinClock(at: number | Date): string {
  const { time, period } = kinClockParts(at)
  return `${time} ${period}`
}
