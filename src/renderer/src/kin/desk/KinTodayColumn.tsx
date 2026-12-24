// Kin Desk: the Today column. The morning card after a long absence, calendar (feature c1:
// next-meeting countdown, else the clock), reminders (feature b), Google Tasks, then now playing.
import { useEffect, useState } from 'react'
import { KinNowPlaying } from '../media/KinNowPlaying'
import { KinReminders } from '../reminders/KinReminders'
import { KinCalendarBlock } from '../calendar/KinCalendarBlock'
import { KinMorningCard } from '../morning/KinMorningCard'
import { KinTasks } from '../tasks/KinTasks'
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
    <aside className="kin-today scrollbar-sleek" aria-label="Today" data-orca-scrollbars="sleek">
      <KinMorningCard now={now.getTime()} />
      <KinCalendarBlock now={now.getTime()} />
      <KinReminders now={now.getTime()} />
      <KinTasks now={now.getTime()} />
      <KinNowPlaying />
    </aside>
  )
}
