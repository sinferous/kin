// Kin: offers what the sign-in from before does not permit: to change events, and Google Tasks.
// The calendar stays readable without it, also while the user is in the browser.
import { useState } from 'react'
import type { KinCalendarState } from '../../../../shared/kin/kin-calendar-types'
import type { KinGoogleAccess } from '../../../../shared/kin/kin-google-types'
import { Button } from '@/components/ui/button'
import { kinCalendarAction } from './use-kin-calendar'

const HIDDEN_KEY = 'kin.google.offerHidden'

/** What a new sign-in brings, or null when Kin has it all. */
export function kinGoogleOffer({ events, tasks }: KinGoogleAccess): string | null {
  if (events && tasks) {
    return null
  }
  if (events) {
    return 'Kin can show your Google Tasks here.'
  }
  return tasks
    ? 'Kin can add and change events here.'
    : 'Kin can change events and show your Google Tasks here.'
}

export function KinGoogleOffer({
  state
}: {
  state: Extract<KinCalendarState, { status: 'connected' }>
}): React.JSX.Element | null {
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDDEN_KEY) === 'true')
  const offer = kinGoogleOffer(state.access)
  if (state.signingIn) {
    return (
      <div className="kin-offer" role="status">
        <p>Finish the sign-in in your browser…</p>
        <div className="kin-offer-actions">
          <Button size="sm" variant="ghost" onClick={() => kinCalendarAction('cancel')}>
            Cancel
          </Button>
        </div>
      </div>
    )
  }
  if (!state.signInError && (!offer || hidden)) {
    return null
  }
  const hide = (): void => {
    localStorage.setItem(HIDDEN_KEY, 'true')
    setHidden(true)
    kinCalendarAction('cancel')
  }
  return (
    <div className="kin-offer">
      {state.signInError ? (
        <p className="is-error">{state.signInError}</p>
      ) : (
        <p>{offer} Google asks you one time.</p>
      )}
      <div className="kin-offer-actions">
        <Button size="sm" onClick={() => kinCalendarAction('connect')}>
          {state.signInError ? 'Try again' : 'Allow in Google'}
        </Button>
        <Button size="sm" variant="ghost" onClick={hide}>
          Not now
        </Button>
      </div>
    </div>
  )
}
