// Kin: the current time as state, refreshed on an interval, so render stays pure.
import { useEffect, useState } from 'react'

export function useKinNow(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), intervalMs)
    return () => window.clearInterval(timer)
  }, [intervalMs])
  return now
}
