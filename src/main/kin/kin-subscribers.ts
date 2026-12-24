// Kin: the windows that show a state of the main process. Each one gets every new version of it.
import { webContents, type WebContents } from 'electron'

export class KinSubscribers<T> {
  private readonly channel: string
  private readonly ids = new Set<number>()

  constructor(channel: string) {
    this.channel = channel
  }

  add(sender: WebContents): void {
    if (!this.ids.has(sender.id)) {
      this.ids.add(sender.id)
      sender.once('destroyed', () => this.ids.delete(sender.id))
    }
  }

  send(state: T): void {
    for (const id of this.ids) {
      const target = webContents.fromId(id)
      if (!target || target.isDestroyed()) {
        this.ids.delete(id)
        continue
      }
      target.send(this.channel, state)
    }
  }
}
