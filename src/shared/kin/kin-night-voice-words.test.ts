import { describe, expect, it } from 'vitest'
import { kinNightVoiceTask } from './kin-night-voice-words'

describe('kinNightVoiceTask', () => {
  it('takes the words after "Tonight"', () => {
    expect(kinNightVoiceTask('Tonight, sort the photos by date.')).toBe('Sort the photos by date.')
    expect(kinNightVoiceTask(' tonight: make three posts')).toBe('Make three posts')
    expect(kinNightVoiceTask('TONIGHT check the menu. Then tell me the errors.')).toBe(
      'Check the menu. Then tell me the errors.'
    )
    expect(kinNightVoiceTask('Tonight. überprüfe die Seite')).toBe('Überprüfe die Seite')
  })

  it('says when no task follows', () => {
    expect(kinNightVoiceTask('Tonight.')).toBe('')
    expect(kinNightVoiceTask('tonight')).toBe('')
  })

  it('leaves all other words to the chat', () => {
    for (const words of [
      'Make the poster for tonight',
      "Tonight's menu needs a new price",
      'Tonight’s menu needs a new price',
      'Tonightly report',
      'Do it tonight, please',
      ''
    ]) {
      expect(kinNightVoiceTask(words), words).toBeNull()
    }
  })
})
