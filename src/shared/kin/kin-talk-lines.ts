// Kin talk: the lines that Kin says. All lines of one kind mean the same; only the words differ.
// Every line is said once before one comes back, and never twice in a row.

export type KinTalkKind = 'done' | 'waiting' | 'failed'
export type KinTalkSubject = {
  /** "Site", "Site and Shop" or "4 chats". */
  who: string
  many: boolean
}

export const MAX_CALL_ME = 30

/** {me}: what Kin calls the person. {who}: the chats. {is} and {has} follow the number of chats. */
export const KIN_TALK_LINES: Record<KinTalkKind, readonly string[]> = {
  done: [
    '{me}, {who} {is} done.',
    '{me}, {who} {is} all wrapped up.',
    '{me}, {who} {is} done and dusted.',
    '{me}, {who} just crossed the finish line.',
    '{me}, {who} {has} finished the job.',
    'Good news, {me}. {who} {is} finished.',
    '{me}, you can tick {who} off the list. All done.',
    '{me}, {who} {is} finished and ready for your eyes.',
    'That is a wrap on {who}, {me}.',
    '{me}, {who} {is} done, and nobody got hurt.',
    'Mission complete, {me}. {who} {is} done.',
    '{me}, {who} {is} done. You have earned a coffee.',
    '{me}, {who} {is} signed, sealed and delivered.',
    '{me}, stick a fork in {who}. All done.',
    '{me}, the work on {who} is complete.',
    '{who} {is} finished, {me}. Take a bow.',
    '{me}, {who} {is} done. I barely broke a sweat.',
    '{me}, {who} {is} done, fresh out of the oven.',
    '{me}, {who} {is} in the bag.',
    '{me}, {who} made it to the end, safe and sound.',
    'Ding, {me}. {who} {is} done.',
    '{me}, {who} {has} nothing left to do. All finished.',
    '{me}, {who} {is} finished and waiting for applause.',
    '{me}, job done on {who}. High five.',
    '{me}, {who} {is} done. Your move.',
    'Curtain down on {who}, {me}. All finished.',
    '{me}, {who} clocked out. The work is done.',
    '{me}, {who} got there in one piece. Finished.',
    'Touchdown, {me}. {who} {is} finished.',
    '{me}, {who} {is} complete. Hold your tears.',
    '{me}, {who} {is} done. Please imagine a drum roll.',
    '{me}, one less thing to worry about. {who} {is} done.',
    '{me}, {who} {is} over the line.',
    '{me}, {who} did the homework. All finished.',
    '{me}, {who} {is} done. Engine off, keys on the table.',
    '{me}, the last brick is in. {who} {is} finished.',
    '{me}, {who} {is} done. Try to look surprised.',
    'All set, {me}. {who} {is} finished.',
    '{me}, consider {who} handled.',
    '{me}, {who} {has} put the tools down. Work complete.',
    'Order up, {me}. {who} {is} ready.',
    '{me}, {who} {is} finished. Come and see.',
    '{me}, {who} came, saw and finished.',
    '{me}, that was the last of it. {who} {is} done.',
    'Knock knock, {me}. {who} {is} done.',
    '{me}, {who} stuck the landing. All done.',
    'Full stop, {me}. {who} {is} finished.',
    '{me}, {who} {is} finished. I will be here, being modest.'
  ],
  waiting: [
    '{me}, {who} {is} waiting for you.',
    '{me}, {who} {has} a question for you.',
    'Quick one, {me}. {who} {is} waiting for your answer.',
    '{me}, {who} cannot go on without you.',
    '{me}, {who} {is} stuck until you say something.',
    'Your turn, {me}. {who} {is} waiting.',
    '{me}, {who} could use a word from you.',
    '{me}, {who} {is} on hold, and you have the answer.'
  ],
  failed: [
    '{me}, {who} stopped with an error.',
    '{me}, {who} hit a wall. There is an error.',
    'Bad news, {me}. {who} stopped with an error.',
    '{me}, {who} tripped over an error.',
    '{me}, {who} ran into an error and stopped.',
    'Bump in the road, {me}. {who} stopped with an error.',
    '{me}, {who} did not make it. There is an error.',
    '{me}, an error stopped {who}.'
  ]
}

export class KinTalkLines {
  private readonly left = new Map<KinTalkKind, string[]>()
  private readonly last = new Map<KinTalkKind, string>()

  /** `callMe` is asked for each line, so a new name counts at once. */
  constructor(
    private readonly callMe: () => string,
    private readonly random: () => number = Math.random
  ) {}

  /** `named` is false for the second part of a longer line: the name is said once. */
  line(kind: KinTalkKind, { who, many }: KinTalkSubject, named = true): string {
    const words: Record<string, string> = {
      me: named ? this.callMe().trim() : '',
      who,
      is: many ? 'are' : 'is',
      has: many ? 'have' : 'has'
    }
    const pattern = words.me
      ? this.next(kind)
      : this.next(kind)
          .replace(/^\{me\}, /, '')
          .replace(', {me}', '')
    return pattern
      .replace(/\{(\w+)\}/g, (_, word: string) => words[word])
      .replace(/(^|[.!?] )(\p{Ll})/gu, (_, before: string, letter: string) => {
        return before + letter.toUpperCase()
      })
  }

  private next(kind: KinTalkKind): string {
    let left = this.left.get(kind) ?? []
    if (left.length === 0) {
      left = [...KIN_TALK_LINES[kind]]
    }
    // Only after a refill can the last line be in here.
    const choices = left.filter((line) => line !== this.last.get(kind))
    const line = choices[Math.floor(this.random() * choices.length)]
    this.left.set(
      kind,
      left.filter((other) => other !== line)
    )
    this.last.set(kind, line)
    return line
  }
}
