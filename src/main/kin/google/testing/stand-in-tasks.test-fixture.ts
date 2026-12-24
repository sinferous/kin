// Kin: the tasks of the stand-in for Google. Rules from Google's documents of the Tasks API:
// tasklists.list, tasks.list, tasks.insert, tasks.patch and tasks.delete.
import { refuse, type StandInAnswer, type StandInCall } from './kin-google-stand-in.test-fixture'
import { merge, pick, readFields } from './stand-in-calendar.test-fixture'

export type StandInTask = {
  id: string
  title: string
  status: 'needsAction' | 'completed'
  position: string
  notes?: string
  due?: string
  completed?: string
  parent?: string
  /** Done in one of Google's own apps. */
  hidden?: boolean
  /** From a document or a chat. */
  assignmentInfo?: object
  [field: string]: unknown
}
/** The title of a list is its id too. */
export type StandInLists = Map<string, Map<string, StandInTask>>

const TASK_FIELDS =
  'kind id etag title updated selfLink parent position notes status due completed deleted hidden links webViewLink assignmentInfo'.split(
    ' '
  )

export function answerTasks(
  lists: StandInLists,
  call: StandInCall,
  next: (name: string) => string
): StandInAnswer {
  if (call.path === 'users/@me/lists' && call.method === 'GET') {
    const items = [...lists.keys()].map((title) => ({ id: title, title }))
    return page(call, items, ['id', 'title'])
  }
  const [root, listId, part, id] = call.path.split('/')
  const list = lists.get(listId)
  if (root !== 'lists' || part !== 'tasks' || !list) {
    return refuse(404, 'notFound', 'Not Found')
  }
  if (!id) {
    return call.method === 'POST' ? insert(list, call, next('task')) : listTasks(list, call)
  }
  const task = list.get(id)
  if (!task) {
    return refuse(404, 'notFound', 'Not Found')
  }
  if (call.method === 'DELETE') {
    // The documents do not say what happens to the parts, so here they stay.
    list.delete(id)
    return { status: 204 }
  }
  return keep(list, { ...merge(task, call.body), id } as StandInTask)
}

/** Google keeps only the day of `due`, and sets or clears the time of completion. */
function keep(list: Map<string, StandInTask>, asked: StandInTask): StandInAnswer {
  if (asked.title.length > 1024 || (asked.notes ?? '').length > 8192) {
    return refuse(400, 'invalid', 'Invalid task.')
  }
  const { due, completed, hidden, ...rest } = asked
  const task: StandInTask = {
    ...rest,
    ...(due ? { due: `${due.slice(0, 10)}T00:00:00.000Z` } : {})
  }
  if (task.status === 'completed') {
    Object.assign(task, { hidden, completed: completed ?? new Date().toISOString() })
  }
  list.set(task.id, task)
  return { status: 200, body: task }
}

function insert(list: Map<string, StandInTask>, call: StandInCall, id: string): StandInAnswer {
  // A new task is the first one of its list.
  const position = `0${String(100_000 - list.size).padStart(8, '0')}`
  return keep(list, { title: '', status: 'needsAction', position, ...call.body, id })
}

function listTasks(list: Map<string, StandInTask>, call: StandInCall): StandInAnswer {
  const shows = (name: string, normal: boolean): boolean =>
    (call.query.get(name) ?? String(normal)) === 'true'
  const since = Date.parse(call.query.get('completedMin') ?? '')
  const items = [...list.values()].filter(
    (task) =>
      (task.status !== 'completed' || shows('showCompleted', true)) &&
      (!task.hidden || shows('showHidden', false)) &&
      (!task.assignmentInfo || shows('showAssigned', false)) &&
      (Number.isNaN(since) || !task.completed || Date.parse(task.completed) >= since)
  )
  return page(call, items, TASK_FIELDS)
}

function page({ query }: StandInCall, items: object[], known: string[]): StandInAnswer {
  const tree = readFields(query.get('fields') ?? '')
  const strange = Object.keys(tree.items ?? {}).find((name) => !known.includes(name))
  const size = Number(query.get('maxResults') ?? 20)
  if (strange || size > 100) {
    return refuse(400, 'invalidParameter', `Invalid value ${strange ?? size}`)
  }
  const first = Number(query.get('pageToken') ?? 0)
  const more = first + size < items.length ? { nextPageToken: String(first + size) } : {}
  const body = { items: items.slice(first, first + size), ...more }
  return { status: 200, body: pick(body, query.has('fields') ? tree : null) as object }
}
