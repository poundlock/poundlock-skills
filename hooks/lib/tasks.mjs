// 任务计划与车道制（docs/109，设计在 docs/superpowers/specs/2026-12-02-任务计划与车道制-design.md）：门禁只记不拦的那一半。纯函数，I/O 由 gate.mjs 注入。
//
// 架构师在 S3 把实现拆成任务，写进 03-arch.md 的「任务计划」一节；S5 里每次派发的 description 以任务号开头，门禁把它记进派发行的 task 键，
// 子代理写项目文件落盘之后记进 runs/<id>/writes.jsonl。推进出实现段的那一次，账本拿这三样对照，把出入（没派过、没带任务号、写了计划外的文件、
// 两个任务写同一个文件、同一条车道同时做两个任务……）说给项目经理。只报不拦：任何一类出入都不拒任何东西，读不出、算不出只说一句没核。
//
// 对照用推进出实现段那一刻磁盘上的计划：架构师在实现段改计划（补文件、拆任务）要在「计划改动」里留一行，门禁看不出改动是不是为了让出入消失——
// 只记阶段接受的边界。任务号在一趟里永不复用，去掉的任务留着它那一块、标题末尾标「（已撤销）」：上一轮的派发行对得上号，也不报没派过。
import { isPlainObject } from './stages.mjs'
import { AGENT_ID_RE } from './completion.mjs'
import { quote } from './trusted.mjs'

export const TASK_ID_RE = /^T[1-9]\d{0,2}$/
export const ARCH_DOC = '03-arch.md'
// 不分大小写：门禁的 norm() 在 Windows、macOS 上把路径折成小写（那两处的文件系统本来就不分大小写）。
export const REVIEW_PATH_RE = /^05-review\/T[1-9]\d{0,2}\.md$/i

/** 派发的 description 开头的任务号：T 加一到三位数字（首位非 0），后面紧跟空白、中英文冒号或串尾。别的写法一律 null。 */
export function taskIdOfDescription(desc) {
  if (typeof desc !== 'string') return null
  const m = /^(T[1-9]\d{0,2})(?=[\s：:]|$)/.exec(desc)
  return m ? m[1] : null
}

// 「任务计划」这一节的标题：## 或 ###，前面可以带阿拉伯或中文序号（「5.」「六、」），后面可以带括号说明（「（T1–T3）」）。
const SECTION_RE = /^(#{2,3})\s+(?:\d+(?:\.\d+)*[.、．]?\s*|[一二三四五六七八九十百]+[、.．]\s*)?任务计划\s*(?:[（(][^）)]*[）)])?\s*$/
const HEADING_RE = /^(#{1,6})\s/
const BLOCK_RE = /^#{3,4}\s+(T[1-9]\d{0,2})[：:]\s*(.*)$/
// 键行：无序或有序列表项，键可以加粗（「**车道**：」「**车道：**」）。
const KEY_RE = /^\s*(?:[-*+]|\d+[.)])\s*(?:\*\*)?(车道|依赖|文件|评审)(?:\*\*)?\s*[：:]\s*(?:\*\*)?\s*(.*)$/
const SUBITEM_RE = /^\s+(?:[-*+]|\d+[.)])\s+/
const FENCE_RE = /^\s*(?:```|~~~)/
const WITHDRAWN_RE = /[（(]已撤销[）)]\s*$/

function normPath(p) {
  let s = p.trim().split('\\').join('/')
  while (s.startsWith('./')) s = s.slice(2)
  while (s.endsWith('/')) s = s.slice(0, -1)
  return s
}

function filesOf(value) {
  const out = []
  const re = /`([^`]*)`/g
  let m
  while ((m = re.exec(value)) !== null) {
    const p = normPath(m[1])
    if (p) out.push(p)
  }
  return out
}

// 「文件：」的值：反引号里的路径；没有反引号、也不是「无……」的，按顿号、逗号、空白切开，留下像路径的（带 / 或 .）。
function filesOfValue(value) {
  if (value.includes('`')) return filesOf(value)
  if (value.startsWith('无')) return []
  return value
    .split(/[、,，\s]+/)
    .map((s) => normPath(s.replace(/[*（(].*$/, '')))
    .filter((s) => s && /[/.]/.test(s))
}

/**
 * 03-arch.md 的原文 → 任务计划。
 * @returns {{ status: 'absent' } | { status: 'unparsable', reason: string } |
 *   { status: 'ok', tasks: Map<string, { id: string, lane: string, deps: string[], files: string[], review: boolean|null, withdrawn: boolean }> }}
 */
export function parsePlan(text) {
  if (typeof text !== 'string') return { status: 'absent' }
  const lines = text.split(/\r?\n/)
  const start = lines.findIndex((l) => SECTION_RE.test(l))
  if (start < 0) return { status: 'absent' }
  const level = SECTION_RE.exec(lines[start])[1].length
  // 这一节到同级或更高级的标题为止；任务块的标题（### T<号>：）不算，围栏代码里的行也不算。
  let end = lines.length
  let fenced = false
  for (let i = start + 1; i < lines.length; i++) {
    if (FENCE_RE.test(lines[i])) {
      fenced = !fenced
      continue
    }
    if (fenced || BLOCK_RE.test(lines[i])) continue
    const h = HEADING_RE.exec(lines[i])
    if (h && h[1].length <= level) {
      end = i
      break
    }
  }
  const tasks = new Map()
  let cur = null
  const done = () => {
    if (!cur) return null
    const c = cur
    cur = null
    if (!c.withdrawn && c.lane === null) return `${c.id} 缺「车道」`
    if (!c.withdrawn && c.files === null) return `${c.id} 缺「文件」`
    if (!c.withdrawn && c.emptyFiles && c.files.length === 0) return `${c.id} 的「文件」是空的`
    tasks.set(c.id, { id: c.id, lane: c.lane ?? '', deps: c.deps, files: c.files ?? [], review: c.review, withdrawn: c.withdrawn })
    return null
  }
  fenced = false
  for (let i = start + 1; i < end; i++) {
    const line = lines[i]
    if (FENCE_RE.test(line)) {
      fenced = !fenced
      continue
    }
    if (fenced) continue
    const b = BLOCK_RE.exec(line)
    if (b) {
      const bad = done()
      if (bad) return { status: 'unparsable', reason: bad }
      if (tasks.has(b[1])) return { status: 'unparsable', reason: `任务号 ${b[1]} 出现了不止一次` }
      cur = { id: b[1], lane: null, deps: [], files: null, review: null, withdrawn: WITHDRAWN_RE.test(b[2]), collect: false, emptyFiles: false }
      continue
    }
    if (HEADING_RE.test(line)) {
      // 节里不是任务块的小标题（例如「计划改动」）：上一个任务到此为止，它下面的键不归任何任务。
      const bad = done()
      if (bad) return { status: 'unparsable', reason: bad }
      continue
    }
    if (!cur) continue
    const k = KEY_RE.exec(line)
    if (k) {
      const value = k[2].trim()
      cur.collect = false
      if (k[1] === '车道') cur.lane = value.replace(/[`*]/g, '').trim().split(/[\s（(，,]/)[0].replace(/^poundlock:/, '')
      else if (k[1] === '依赖') cur.deps = value.match(/T[1-9]\d{0,2}(?!\d)/g) ?? []
      else if (k[1] === '文件') {
        cur.files = filesOfValue(value)
        cur.emptyFiles = value === ''
        cur.collect = value === ''
      } else if (k[1] === '评审') {
        const v = value.replace(/[`*]/g, '').trim()
        cur.review = v.startsWith('不要') ? false : v.startsWith('要') ? true : null
      }
      continue
    }
    if (cur.collect && SUBITEM_RE.test(line)) {
      cur.files.push(...filesOfValue(line.replace(SUBITEM_RE, '').trim()))
      continue
    }
    if (line.trim() !== '') cur.collect = false
  }
  const bad = done()
  if (bad) return { status: 'unparsable', reason: bad }
  if (tasks.size === 0) return { status: 'unparsable', reason: '「任务计划」一节里没有任务块（块标题要写成「### T1：……」）' }
  return { status: 'ok', tasks }
}

/** writes.jsonl 的一行：子代理写了一个项目文件（落盘之后记）。key 是规范化之后的绝对路径，path 是相对项目根的显示路径。 */
export function writeLine({ at, agentId, role, key, path }) {
  return JSON.stringify({ kind: 'write', v: 1, at, agent_id: agentId, role, key, path })
}

/** writes.jsonl 的原文 → 写入行。坏行、形状不对、agent_id 不合法的跳过（Edit/Write 写不进这个文件，Bash 写得进）。 */
export function readWrites(text) {
  const out = []
  if (typeof text !== 'string') return out
  for (const line of text.split('\n')) {
    if (!line.trim()) continue
    let v
    try {
      v = JSON.parse(line)
    } catch {
      continue
    }
    if (!isPlainObject(v) || v.kind !== 'write') continue
    if (typeof v.agent_id !== 'string' || !AGENT_ID_RE.test(v.agent_id)) continue
    if (typeof v.path !== 'string' || v.path === '' || typeof v.key !== 'string' || typeof v.role !== 'string' || typeof v.at !== 'string') continue
    out.push({ at: v.at, agent_id: v.agent_id, role: v.role, key: v.key, path: v.path })
  }
  return out
}

const KIND_ORDER = ['never-dispatched', 'no-task-id', 'unknown-task', 'lane-mismatch', 'outside-files', 'shared-file', 'lane-overlap', 'lane-overlap-unchecked']
const byTaskNo = (a, b) => Number(a.slice(1)) - Number(b.slice(1))

// foldCase：Windows、macOS 上路径不分大小写，两边都折小写再比（门禁按平台传）。
function covers(files, path, foldCase = false) {
  const fold = (s) => (foldCase ? s.toLowerCase() : s)
  const p = fold(normPath(path))
  return files.some((f) => p === fold(f) || p.startsWith(`${fold(f)}/`))
}

function overlaps(wa, wb) {
  return wa.some((a) => wb.some((b) => a.start < b.end && b.start < a.end))
}

/**
 * 对照任务计划与实现段的派发、写入。
 * dispatches：readDispatchLog(...).dispatches；stopsAt：Map(agent_id → 最后一条停下行的 at)；writes：readWrites(...)；
 * implStageId：实现段的段 id；producers：实现段的产者名单——只拿派给它们的派发算（评审的 at-qa、派架构师时带的任务号都不算），
 * 「没带任务号」只报第一条带任务号的派发之后的（之前的是升级之前那一轮）；foldCase：路径不分大小写比。
 * @returns {{ findings: Array<object> }}
 */
export function compareTasks({ plan, dispatches, stopsAt, writes, implStageId, producers, foldCase = false }) {
  if (!isPlainObject(plan) || plan.status !== 'ok' || !(plan.tasks instanceof Map)) return { findings: [] }
  const tasks = plan.tasks
  const prods = Array.isArray(producers) ? producers : []
  const stops = stopsAt instanceof Map ? stopsAt : new Map()
  const ds = (Array.isArray(dispatches) ? dispatches : []).filter((d) => isPlainObject(d) && d.stage === implStageId && typeof d.role === 'string' && prods.includes(d.role))
  const firstTagged = ds.findIndex((d) => typeof d.task === 'string' && TASK_ID_RE.test(d.task))
  const found = []
  const seen = new Set()
  const push = (f) => {
    const key = JSON.stringify(f)
    if (seen.has(key)) return
    seen.add(key)
    found.push(f)
  }

  const taskOfAgent = new Map()
  const windows = new Map() // 任务号 → [{ start, end }]，前台派发的不在里面
  const foregroundTasks = new Set()
  ds.forEach((d, i) => {
    const task = typeof d.task === 'string' && TASK_ID_RE.test(d.task) ? d.task : null
    if (!task) {
      if (firstTagged >= 0 && i > firstTagged) push({ kind: 'no-task-id', role: d.role, agentId: d.agent_id })
      return
    }
    const t = tasks.get(task)
    if (!t) {
      push({ kind: 'unknown-task', task, role: d.role })
      return
    }
    taskOfAgent.set(d.agent_id, task)
    if (t.withdrawn) return
    if (d.role !== t.lane) push({ kind: 'lane-mismatch', task, role: d.role, lane: t.lane })
    if (d.mode === 'background') {
      const start = Date.parse(d.at)
      const stopAt = stops.get(d.agent_id)
      const end = typeof stopAt === 'string' && !Number.isNaN(Date.parse(stopAt)) ? Date.parse(stopAt) : Infinity
      if (!Number.isNaN(start)) {
        if (!windows.has(task)) windows.set(task, [])
        windows.get(task).push({ start, end })
      }
    } else {
      foregroundTasks.add(task)
    }
  })

  const dispatched = new Set(ds.map((d) => d.task).filter((x) => typeof x === 'string'))
  for (const t of tasks.values()) {
    if (!t.withdrawn && !dispatched.has(t.id)) push({ kind: 'never-dispatched', task: t.id })
  }

  const writersOf = new Map() // 比对用的路径（foldCase 时折小写）→ { path：第一次见到的写法, tasks：写过它的任务号集合 }
  for (const w of Array.isArray(writes) ? writes : []) {
    const task = taskOfAgent.get(w.agent_id)
    if (!task) continue
    const t = tasks.get(task)
    if (!t || t.withdrawn) continue
    const path = normPath(w.path)
    const key = foldCase ? path.toLowerCase() : path
    if (!covers(t.files, path, foldCase)) push({ kind: 'outside-files', task, path })
    if (!writersOf.has(key)) writersOf.set(key, { path, tasks: new Set() })
    writersOf.get(key).tasks.add(task)
  }
  for (const { path, tasks: set } of writersOf.values()) {
    const ids = [...set].sort(byTaskNo)
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const [a, b] = [ids[i], ids[j]]
        const bothListed = covers(tasks.get(a).files, path, foldCase) && covers(tasks.get(b).files, path, foldCase)
        const together = overlaps(windows.get(a) ?? [], windows.get(b) ?? [])
        if (!bothListed || together) push({ kind: 'shared-file', path, tasks: [a, b] })
      }
    }
  }

  const lanes = new Map() // 车道 → 派过的任务号
  for (const task of dispatched) {
    const t = tasks.get(task)
    if (!t || t.withdrawn) continue
    if (!lanes.has(t.lane)) lanes.set(t.lane, [])
    lanes.get(t.lane).push(task)
  }
  for (const [lane, list] of lanes) {
    if (list.some((task) => foregroundTasks.has(task))) {
      push({ kind: 'lane-overlap-unchecked', lane })
      continue
    }
    const ids = list.sort(byTaskNo)
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        if (overlaps(windows.get(ids[i]) ?? [], windows.get(ids[j]) ?? [])) push({ kind: 'lane-overlap', lane, tasks: [ids[i], ids[j]] })
      }
    }
  }

  return { findings: found.sort((x, y) => KIND_ORDER.indexOf(x.kind) - KIND_ORDER.indexOf(y.kind)) }
}

function findingLine(f) {
  switch (f.kind) {
    case 'never-dispatched':
      return `任务 ${quote(f.task)} 在计划里，实现段一次都没派过。`
    case 'no-task-id':
      return `派 ${quote(f.role)} 的一次派发（${quote(f.agentId)}）description 开头没有任务号。`
    case 'unknown-task':
      return `派 ${quote(f.role)} 时带的任务号 ${quote(f.task)} 不在任务计划里。`
    case 'lane-mismatch':
      return `任务 ${quote(f.task)} 的车道是 ${quote(f.lane)}，派的却是 ${quote(f.role)}。`
    case 'outside-files':
      return `任务 ${quote(f.task)} 写了它「文件」之外的 ${quote(f.path)}。`
    case 'shared-file':
      return `任务 ${quote(f.tasks[0])} 与 ${quote(f.tasks[1])} 都写了 ${quote(f.path)}（没有都列在「文件」里，或者两边同时在做）。`
    case 'lane-overlap':
      return `车道 ${quote(f.lane)} 上任务 ${quote(f.tasks[0])} 与 ${quote(f.tasks[1])} 同时在做。`
    case 'lane-overlap-unchecked':
      return `车道 ${quote(f.lane)} 有前台派发，记不到开始时刻，车道内排没排队这一次没有核。`
    default:
      return null
  }
}

// 只是说明、不算出入的几类：前台派发记不到开始时刻，车道内排没排队没核。只有这几类时回传说「对得上」，再补一句没核的（一趟真实 run 里
// 两条车道都是前台派发，回传原来写成「有出入」，docs/111）。
const INFO_KINDS = new Set(['lane-overlap-unchecked'])

/** 推进出实现段时给项目经理的【任务】回传。 */
export function renderTaskNotice({ status, reason, findings }) {
  if (status === 'unparsable') return `【任务】${quote(`03-arch.md`)} 的任务计划解析不出（${quote(reason ?? '')}），这一次没有核。`
  const sorted = (Array.isArray(findings) ? findings : []).slice().sort((x, y) => KIND_ORDER.indexOf(x.kind) - KIND_ORDER.indexOf(y.kind))
  const issues = sorted.filter((f) => !INFO_KINDS.has(f.kind)).map(findingLine).filter(Boolean)
  const notes = sorted.filter((f) => INFO_KINDS.has(f.kind)).map(findingLine).filter(Boolean)
  const tail = notes.length ? '\n' + notes.map((l) => `- ${l}`).join('\n') : ''
  if (issues.length === 0) return '【任务】实现段派出去的任务与写入的文件，和任务计划对得上。' + tail
  return (
    '【任务】实现段的派发与写入，和 03-arch.md 的任务计划有出入（只报不拦，不是推进的条件）：\n' +
    issues.map((l) => `- ${l}`).join('\n') +
    tail +
    '\n计划外的写入、两个任务写同一个文件：读一眼是漏列还是越界；越界碰了别的任务的东西的交架构师看要不要重做，都写进交付文档。'
  )
}
