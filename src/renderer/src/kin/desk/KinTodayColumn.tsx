// Kin Desk: the Today column. Calendar on top (feature c1: next-meeting countdown, else the clock),
// reminders (feature b), then now playing.
import { useEffect, useState } from 'react'
import { KinNowPlaying } from '../media/KinNowPlaying'
import { KinReminders } from '../reminders/KinReminders'
import { KinCalendarBlock } from '../calendar/KinCalendarBlock'
import { useKinDeskStore } from './kin-desk-store'

function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const tick = (): void => setNow(new Date())
    const align = window.setTimeout(
      () => {
        tick()
        timer = window.setInterval(tick, 60_000)
      },
      60_000 - (Date.now() % 60_000)
    )
    let timer: number | undefined
    return () => {
      window.clearTimeout(align)
      if (timer) {
        window.clearInterval(timer)
      }
    }
  }, [])
  return now
}

export function KinTodayColumn(): React.JSX.Element | null {
  const open = useKinDeskStore((s) => s.todayOpen)
  const now = useMinuteClock()
  if (!open) {
    return null
  }
  return (
    <aside className="kin-today" aria-label="Today">
      <KinCalendarBlock now={now.getTime()} />
      <KinReminders now={now.getTime()} />
      <KinNowPlaying />
    </aside>
  )
}
