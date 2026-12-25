// Kin voice: the "Talk to Kin" and "Kin talks back" parts of Settings, Voice.
import { useEffect, useId, useState } from 'react'
import { isMac } from '@/app-shell/chrome/app-window-chrome'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { SettingsGroup } from '@/components/settings/section-layout/SettingsGroup'
import {
  SettingsRow,
  SettingsSwitchRow
} from '@/components/settings/form-controls/SettingsFormControls'
import { kinAccelerator, kinKeyLabel } from './kin-key-label'
import { KIN_PIPER_VOICE, type KinPiperState } from '../../../../shared/kin/kin-piper-types'
import { KinTalkLines, MAX_CALL_ME } from '../../../../shared/kin/kin-talk-lines'
import { hushKinVoice, kinTalkVoices, sayWithKinVoice } from './kin-talk-voice'
import {
  changeKinVoiceSettings,
  loadKinVoiceStatus,
  pickKinVoiceNameFolder,
  useKinVoiceStatus
} from './kin-voice-status'

/** "Listen" says a different line each time, with the name that is set. */
const sampleLines = new KinTalkLines(
  () => useKinVoiceStatus.getState().status?.settings.callMe ?? ''
)

/** Saved when the person leaves the field or presses Enter. */
function CallMeField(props: {
  value: string
  onChange: (callMe: string) => void
}): React.JSX.Element {
  const [text, setText] = useState(props.value)
  return (
    <Input
      className="h-8 w-48"
      aria-label="What Kin calls you"
      placeholder="No name"
      maxLength={MAX_CALL_ME}
      value={text}
      onChange={(event) => setText(event.target.value)}
      onBlur={() => {
        const callMe = text.trim()
        setText(callMe)
        if (callMe !== props.value) {
          props.onChange(callMe)
        }
      }}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.currentTarget.blur()
        }
      }}
    />
  )
}

/** Click, then press the keys. Esc keeps the old key. */
function KeyField(props: {
  label: string
  value: string
  onChange: (key: string) => void
}): React.JSX.Element {
  const [recording, setRecording] = useState(false)
  return (
    <div className="flex items-center gap-2">
      <Button
        variant="outline"
        size="sm"
        aria-label={`${props.label}: ${kinKeyLabel(props.value) || 'off'}. Click to change`}
        onClick={() => setRecording(true)}
        onBlur={() => setRecording(false)}
        onKeyDown={(event) => {
          if (!recording) {
            return
          }
          event.preventDefault()
          event.stopPropagation()
          if (event.key === 'Escape') {
            setRecording(false)
            return
          }
          const key = kinAccelerator(event.nativeEvent)
          if (key) {
            setRecording(false)
            props.onChange(key)
          }
        }}
      >
        {recording ? 'Press the keys' : kinKeyLabel(props.value) || 'Off'}
      </Button>
      {props.value && !recording ? (
        <Button variant="ghost" size="sm" onClick={() => props.onChange('')}>
          Turn off
        </Button>
      ) : null}
    </div>
  )
}

/** Windows gives its voices a moment after the first question. */
function useVoices(): SpeechSynthesisVoice[] {
  const [voices, setVoices] = useState(kinTalkVoices)
  useEffect(() => {
    const read = (): void => setVoices(kinTalkVoices())
    read()
    speechSynthesis.addEventListener('voiceschanged', read)
    return () => speechSynthesis.removeEventListener('voiceschanged', read)
  }, [])
  return voices
}

/** The state of the Piper voice; asks again while it downloads. */
function usePiper(): { piper: KinPiperState | null; install: () => void } {
  const [piper, setPiper] = useState<KinPiperState | null>(null)
  const downloading = piper?.step === 'downloading'
  useEffect(() => {
    const read = (): void => void window.api.kin.voice.piper().then(setPiper)
    read()
    if (!downloading) {
      return
    }
    const timer = setInterval(read, 500)
    return () => clearInterval(timer)
  }, [downloading])
  const install = (): void => {
    setPiper({ step: 'downloading', percent: 0 })
    void window.api.kin.voice.installPiper().then(setPiper)
  }
  return { piper, install }
}

function piperNote(piper: KinPiperState | null): string | undefined {
  if (piper?.step === 'missing') {
    return (
      piper.error ??
      `Piper sounds more natural and runs on this ${isMac ? 'Mac' : 'PC'}. Until you download it (${piper.megabytes} MB), Kin uses a ${isMac ? 'Mac' : 'Windows'} voice.`
    )
  }
  return piper?.step === 'downloading'
    ? `Kin uses a ${isMac ? 'Mac' : 'Windows'} voice until Piper is ready.`
    : undefined
}

function keyNote(ready: boolean, text: string): string {
  return ready ? text : 'Another app uses this key. Pick a different one.'
}

export function KinVoiceSettings(): React.JSX.Element | null {
  const status = useKinVoiceStatus((s) => s.status)
  const voices = useVoices()
  const { piper, install } = usePiper()
  const voiceLabelId = useId()
  useEffect(() => {
    void loadKinVoiceStatus()
    return hushKinVoice
  }, [])
  if (!status) {
    return null
  }
  const { settings, names } = status
  const hasPiper = piper !== null && piper.step !== 'unsupported'
  const voice =
    hasPiper && settings.voice === KIN_PIPER_VOICE
      ? KIN_PIPER_VOICE
      : (voices.find((v) => v.name === settings.voice)?.name ?? '')
  const piperChosen = voice === KIN_PIPER_VOICE
  const change = (part: Partial<typeof settings>): void => void changeKinVoiceSettings(part)
  return (
    <>
      <SettingsGroup title="Talk from any app">
        <SettingsRow
          label="Talk key"
          description={keyNote(
            status.keyReady,
            'Press it in any app and speak. Press it again to stop. Esc cancels.'
          )}
          control={
            <KeyField label="Talk key" value={settings.key} onChange={(key) => change({ key })} />
          }
        />
        <SettingsSwitchRow
          label="Send by itself"
          description="Your message goes to the last chat you used, 3 seconds after you stop. Off: it waits there until you press Enter."
          checked={settings.autoSend}
          onChange={() => change({ autoSend: !settings.autoSend })}
        />
        <SettingsRow
          label="Names to spell right"
          description={
            names.length > 0
              ? `${names.length} names from your notes: ${names.slice(0, 6).join(', ')}${names.length > 6 ? ' and more' : ''}`
              : 'Pick folders with a note for each client or project. Kin reads only the file names.'
          }
          control={
            <Button variant="outline" size="sm" onClick={() => void pickKinVoiceNameFolder()}>
              Add folder
            </Button>
          }
        />
        {settings.nameFolders.map((folder) => (
          <SettingsRow
            key={folder}
            label={<span className="break-all font-normal">{folder}</span>}
            control={
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Remove ${folder}`}
                onClick={() =>
                  change({ nameFolders: settings.nameFolders.filter((f) => f !== folder) })
                }
              >
                Remove
              </Button>
            }
          />
        ))}
      </SettingsGroup>
      <SettingsGroup title="Kin talks back">
        <SettingsSwitchRow
          label="Speak"
          description="Kin tells you when a chat has finished, waits for you or has stopped with an error. It is quiet while you talk and during your meetings."
          checked={!settings.muted}
          onChange={() => change({ muted: !settings.muted })}
        />
        <SettingsRow
          label="What Kin calls you"
          description="Kin says this name when it tells you about a chat. Leave it empty for no name."
          control={
            <CallMeField value={settings.callMe} onChange={(callMe) => change({ callMe })} />
          }
        />
        <SettingsRow
          label="Read aloud key"
          description={keyNote(
            status.readKeyReady,
            'Reads the last answer. Press it again to stop. Code, links and passwords are left out.'
          )}
          control={
            <KeyField
              label="Read aloud key"
              value={settings.readKey}
              onChange={(readKey) => change({ readKey })}
            />
          }
        />
        <SettingsRow
          label="Voice"
          labelId={voiceLabelId}
          description={piperChosen ? piperNote(piper) : undefined}
          control={
            <div className="flex items-center gap-2">
              <Select value={voice} onValueChange={(name) => change({ voice: name })}>
                <SelectTrigger size="sm" className="min-w-48" aria-labelledby={voiceLabelId}>
                  <SelectValue placeholder="First English voice" />
                </SelectTrigger>
                <SelectContent>
                  {hasPiper ? <SelectItem value={KIN_PIPER_VOICE}>Piper</SelectItem> : null}
                  {voices.map((v) => (
                    <SelectItem key={v.name} value={v.name}>
                      {v.name.replace(/^Microsoft /, '')}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {piperChosen && piper?.step === 'missing' ? (
                <Button size="sm" onClick={install}>
                  Download
                </Button>
              ) : null}
              {piperChosen && piper?.step === 'downloading' ? (
                <span className="text-sm text-muted-foreground tabular-nums" role="status">
                  {piper.percent < 100 ? `${piper.percent}%` : 'Unpacking'}
                </span>
              ) : null}
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  hushKinVoice()
                  const line = sampleLines.line('done', { who: 'your website', many: false })
                  void sayWithKinVoice(line, voice)
                }}
              >
                Listen
              </Button>
            </div>
          }
        />
      </SettingsGroup>
    </>
  )
}
