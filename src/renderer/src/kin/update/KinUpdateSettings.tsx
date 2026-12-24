// Kin update: the rows in Settings, General. They replace upstream's section, which Kin cannot use.
import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
import { SettingsRow } from '@/components/settings/form-controls/SettingsFormControls'
import { Button } from '@/components/ui/button'
import type { KinUpdateFolderChoice } from '../../../../shared/kin/kin-update-types'
import { useKinNow } from '../use-kin-now'
import { formatDayInText } from '../reminders/kin-reminder-time'
import { kinFolderNote } from './kin-update-words'
import { KinUpdatePopover } from './KinUpdatePanel'
import { useKinUpdate } from './use-kin-update'

const choose = (choice: KinUpdateFolderChoice): void => void window.api.kin.update.folder(choice)

export function KinUpdateSettings(): React.JSX.Element | null {
  const state = useKinUpdate()
  const now = useKinNow(60_000)
  if (!state) {
    return null
  }
  const { own, folder } = state
  if (!own) {
    return (
      <SettingsGroup title="Kin updates">
        <SettingsRow
          label="This Kin"
          description="It runs from its source code, so it does not update itself."
          control={null}
        />
      </SettingsGroup>
    )
  }
  const built = `Built ${formatDayInText(own.builtAt, now)}, from ${own.commit}.`
  if (!state.supported) {
    return (
      <SettingsGroup title="Kin updates">
        <SettingsRow
          label="This Kin"
          description={`${built} To update, run the install line from the Kin page on GitHub again.`}
          control={null}
        />
      </SettingsGroup>
    )
  }
  return (
    <SettingsGroup title="Kin updates">
      <SettingsRow
        label="This Kin"
        description={built}
        control={
          <KinUpdatePopover state={state}>
            <Button size="sm">See the update</Button>
          </KinUpdatePopover>
        }
      />
      <SettingsRow
        label="Folder with new builds"
        // A long path gets its own line in a narrow window; the buttons go below it.
        className="[&>div:first-child]:basis-64"
        description={
          <>
            {folder ? <span className="block break-all">{folder}</span> : null}
            <span className="block">{kinFolderNote(state)}</span>
          </>
        }
        control={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => choose('pick')}>
              {folder ? 'Change' : 'Choose'}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => choose(folder ? 'off' : 'default')}>
              {folder ? 'Turn off' : 'Turn on'}
            </Button>
          </div>
        }
      />
    </SettingsGroup>
  )
}
