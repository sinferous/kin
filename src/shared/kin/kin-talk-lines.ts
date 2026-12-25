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
    '{who} {is} ready, {me}.',
    '{me}, {who} {is} all yours.',
    'Nailed it, {me}. {who} {is} done.',
    '{who} {is} served, {me}.',
    '{me}, {who} {is} in the bag.',
    'Ta-da! {who} {is} done, {me}.',
    '{me}, {who} {is} good to go.',
    '{me}, {who} {is} done. Coffee time.',
    "That's a wrap on {who}, {me}.",
    '{me}, {who} {is} done. High five.',
    '{who} {is} sorted, {me}.',
    '{me}, {who} {is} done. Smooth as butter.',
    'One down, {me}. {who} {is} done.',
    '{me}, {who} {is} done and dusted.',
    'Tick! {who} {is} done, {me}.',
    '{me}, {who} {is} done. Too easy.',
    'Good news, {me}. {who} {is} ready.',
    'Boom! {who} {is} done, {me}.',
    '{me}, {who} {is} wrapped, bow included.',
    '{me}, {who} {is} done. Like magic.',
    '{me}, {who} {is} home and dry.',
    "{me}, {who} {is} done. You're welcome.",
    'Voila, {me}. {who} {is} ready.',
    "{me}, {who} {is} done. What's next?",
    '{me}, {who} {is} hot and ready.',
    '{me}, {who} {is} done. Not bad, right?',
    'Mic drop, {me}. {who} {is} done.',
    "{me}, {who} {is} done. Chef's kiss.",
    'Guess what, {me}? {who} {is} done.',
    '{me}, {who} {is} done. Go stretch.',
    '{me}, {who} {is} ready when you are.',
    'Victory, {me}. {who} {is} done.',
    '{me}, {who} {is} done. Teamwork!',
    '{me}, {who} {is} done. That was fun.',
    '{me}, {who} {is} ready. Take a peek.',
    '{me}, {who} {is} done. We make this look easy.',
    'Another win, {me}. {who} {is} done.',
    '{me}, {who} {is} done. Still got it.',
    'All set, {me}. {who} {is} ready.',
    '{me}, {who} {is} fresh out of the oven.',
    '{me}, {who} {is} done. Your move.'
  ],
  waiting: [
    '{me}, {who} {is} waiting for you.',
    'Your turn, {me}. {who} {is} waiting.',
    '{me}, {who} {has} a question.',
    '{me}, quick question from {who}.',
    '{who} {is} all ears, {me}.',
    '{me}, {who} {is} lost without you.',
    'One sec, {me}. {who} {has} a question.',
    '{me}, {who} {is} waiting for your magic word.'
  ],
  failed: [
    '{me}, {who} hit an error.',
    'Oops, {me}. {who} hit an error.',
    '{me}, {who} hit a snag.',
    'Uh-oh, {me}. {who} hit a snag.',
    '{me}, {who} tripped. Take a look.',
    'Small drama, {me}. {who} hit an error.',
    '{me}, {who} {is} stuck on an error.',
    '{me}, {who} could use a hand. There is an error.'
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
