// 一趟真实 run 花了多少（用法见 docs/00-现行参考.md「量一趟 run 的开销」）：读会话转录与 run 目录，按角色算轮数、token、上下文、最大的工具结果、读图次数、门禁拒绝次数，
// 再从 state.json 的 history 与 dispatches.jsonl 算返工窗口与每个子代理被 H5b 拦回几次。纯函数，读文件由 scripts/run-cost.mjs 做。
//
// 口径：
//   - 同一条助手消息在转录里会拆成几行（一行一个内容块），每行都带 usage：按 message.id 去重，取最后一行的 usage。
//   - 一轮 = 一条不同 message.id 的助手消息。上下文 = input_tokens + cache_creation_input_tokens + cache_read_input_tokens。
//   - 工具结果的大小按字符数（文字块的长度之和）；图片块单独数。
//   - 门禁拒绝：is_error 的工具结果里出现「poundlock <名字>：」的，按名字归类（hook 的拒绝理由都以它开头）。
// 只读：不改任何文件，不打印转录里的正文（只打印工具名、字符数与门禁名）。

function isObj(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v)
}

function textOf(content) {
  if (typeof content === 'string') return { text: content, images: 0 }
  let text = ''
  let images = 0
  if (Array.isArray(content)) {
    for (const c of content) {
      if (!isObj(c)) continue
      if (c.type === 'text' && typeof c.text === 'string') text += c.text
      else if (c.type === 'image') images += 1
    }
  }
  return { text, images }
}

const GATE_RE = /poundlock ([^：:\n]{1,24})[：:]/

/**
 * 一份转录（JSONL 原文）→ 这一个会话或子代理的统计。坏行跳过。
 * @returns {{ turns: number, tokens: { input: number, cacheCreate: number, cacheRead: number, output: number },
 *   startContext: number|null, maxContext: number, startedAt: string|null, endedAt: string|null,
 *   biggestResults: Array<{ tool: string, chars: number }>, imageReads: number, gateDenials: Record<string, number> }}
 */
export function summarizeTranscript(text, { top = 3 } = {}) {
  const byMessage = new Map() // message.id → { at, usage }
  const toolNames = new Map() // tool_use id → 工具名
  const results = []
  let startedAt = null
  let endedAt = null
  for (const line of typeof text === 'string' ? text.split('\n') : []) {
    if (!line.trim()) continue
    let v
    try {
      v = JSON.parse(line)
    } catch {
      continue
    }
    if (!isObj(v)) continue
    if (typeof v.timestamp === 'string' && (v.type === 'assistant' || v.type === 'user')) {
      if (startedAt === null || v.timestamp < startedAt) startedAt = v.timestamp
      if (endedAt === null || v.timestamp > endedAt) endedAt = v.timestamp
    }
    const msg = isObj(v.message) ? v.message : null
    if (v.type === 'assistant' && msg && typeof msg.id === 'string') {
      if (isObj(msg.usage)) byMessage.set(msg.id, { at: v.timestamp ?? null, usage: msg.usage })
      for (const c of Array.isArray(msg.content) ? msg.content : []) {
        if (isObj(c) && c.type === 'tool_use' && typeof c.id === 'string') toolNames.set(c.id, typeof c.name === 'string' ? c.name : '?')
      }
    } else if (v.type === 'user' && msg && Array.isArray(msg.content)) {
      for (const c of msg.content) {
        if (!isObj(c) || c.type !== 'tool_result') continue
        const { text: t, images } = textOf(c.content)
        results.push({ id: c.tool_use_id, chars: t.length, images, isError: c.is_error === true, text: t })
      }
    }
  }
  const tokens = { input: 0, cacheCreate: 0, cacheRead: 0, output: 0 }
  let startContext = null
  let maxContext = 0
  const ordered = [...byMessage.values()].sort((a, b) => String(a.at).localeCompare(String(b.at)))
  for (const { usage } of ordered) {
    const n = (k) => (typeof usage[k] === 'number' ? usage[k] : 0)
    tokens.input += n('input_tokens')
    tokens.cacheCreate += n('cache_creation_input_tokens')
    tokens.cacheRead += n('cache_read_input_tokens')
    tokens.output += n('output_tokens')
    const ctx = n('input_tokens') + n('cache_creation_input_tokens') + n('cache_read_input_tokens')
    if (startContext === null) startContext = ctx
    if (ctx > maxContext) maxContext = ctx
  }
  const gateDenials = {}
  for (const r of results) {
    if (!r.isError) continue
    const m = GATE_RE.exec(r.text)
    if (m) gateDenials[m[1].trim()] = (gateDenials[m[1].trim()] ?? 0) + 1
  }
  const biggestResults = results
    .map((r) => ({ tool: toolNames.get(r.id) ?? '?', chars: r.chars }))
    .sort((a, b) => b.chars - a.chars)
    .slice(0, top)
  return {
    turns: byMessage.size,
    tokens,
    startContext,
    maxContext,
    startedAt,
    endedAt,
    biggestResults,
    imageReads: results.reduce((s, r) => s + r.images, 0),
    gateDenials,
  }
}

/** 子代理的 .meta.json 原文 → { role, description }。agentType 剥掉插件前缀；读不出给 null。 */
export function readMeta(text) {
  try {
    const v = JSON.parse(text)
    if (!isObj(v)) return { role: null, description: null }
    const role = typeof v.agentType === 'string' ? v.agentType.replace(/^[^:]+:/, '') : null
    return { role, description: typeof v.description === 'string' ? v.description : null }
  } catch {
    return { role: null, description: null }
  }
}

/**
 * state.json 与 dispatches.jsonl 的原文 → run 一侧的统计：history 里的回退（段在链上往回走的那一条）、返工窗口（第一次回退到最后一条 history）、
 * 每个子代理被 H5b 拦回几次（停下行 outcome 为 block 的条数）。stageOrder 是阶段链的段序（stages.json 的键）。
 */
export function summarizeRun({ stateText, dispatchesText, stageOrder }) {
  let state = null
  try {
    state = JSON.parse(stateText)
  } catch {}
  const history = isObj(state) && Array.isArray(state.history) ? state.history.filter((h) => isObj(h) && typeof h.stage === 'string') : []
  const order = Array.isArray(stageOrder) ? stageOrder : []
  const rollbacks = []
  for (let i = 1; i < history.length; i++) {
    if (order.indexOf(history[i].stage) < order.indexOf(history[i - 1].stage)) rollbacks.push({ from: history[i - 1].stage, to: history[i].stage, at: history[i].at ?? null })
  }
  const reworkWindow = rollbacks.length ? { from: rollbacks[0].at, to: history[history.length - 1].at ?? null } : null
  const blocksByAgent = {}
  const roleOf = {}
  for (const line of typeof dispatchesText === 'string' ? dispatchesText.split('\n') : []) {
    if (!line.trim()) continue
    let v
    try {
      v = JSON.parse(line)
    } catch {
      continue
    }
    if (!isObj(v) || typeof v.agent_id !== 'string') continue
    if (v.kind === 'dispatch' && typeof v.role === 'string') roleOf[v.agent_id] = v.role
    if (v.kind === 'stop' && v.outcome === 'block') blocksByAgent[v.agent_id] = (blocksByAgent[v.agent_id] ?? 0) + 1
  }
  return { history, rollbacks, reworkWindow, blocksByAgent, roleOf, closedAt: isObj(state) ? state.closed_at ?? null : null }
}

const fmt = (n) => (typeof n === 'number' ? n.toLocaleString('en-US') : '—')
const minutes = (a, b) => (a && b ? ((Date.parse(b) - Date.parse(a)) / 60000).toFixed(1) : '—')

/** 汇总成一份 Markdown。agents：[{ name, role, description, stats }]，第一项是主会话；run 可以是 null。 */
export function renderReport({ agents, run }) {
  const out = ['# 一趟 run 的开销', '']
  const total = { turns: 0, input: 0, cacheCreate: 0, cacheRead: 0, output: 0 }
  for (const a of agents) {
    total.turns += a.stats.turns
    total.input += a.stats.tokens.input
    total.cacheCreate += a.stats.tokens.cacheCreate
    total.cacheRead += a.stats.tokens.cacheRead
    total.output += a.stats.tokens.output
  }
  out.push(`合计：${agents.length} 个会话（主会话加子代理），${fmt(total.turns)} 轮；读缓存 ${fmt(total.cacheRead)}、写缓存 ${fmt(total.cacheCreate)}、输出 ${fmt(total.output)}、新输入 ${fmt(total.input)}。`, '')
  out.push('| 会话 | 角色 | 分钟 | 轮数 | 读缓存 | 写缓存 | 输出 | 开局上下文 | 最大上下文 | 读图 | 门禁拒绝 | H5b 拦回 |')
  out.push('|---|---|---|---|---|---|---|---|---|---|---|---|')
  for (const a of agents) {
    const s = a.stats
    const denials = Object.entries(s.gateDenials).map(([k, v]) => `${k} ${v}`).join('，') || '0'
    const blocks = run && a.agentId ? run.blocksByAgent[a.agentId] ?? 0 : '—'
    out.push(
      `| ${a.name} | ${a.role ?? '—'} | ${minutes(s.startedAt, s.endedAt)} | ${fmt(s.turns)} | ${fmt(s.tokens.cacheRead)} | ${fmt(s.tokens.cacheCreate)} | ${fmt(s.tokens.output)} | ` +
        `${fmt(s.startContext)} | ${fmt(s.maxContext)} | ${s.imageReads} | ${denials} | ${blocks} |`,
    )
  }
  out.push('', '## 最大的工具结果（每个会话前几条，按字符数）', '')
  for (const a of agents) {
    const list = a.stats.biggestResults.filter((r) => r.chars > 0).map((r) => `${r.tool} ${fmt(r.chars)}`).join('；')
    if (list) out.push(`- ${a.name}：${list}`)
  }
  if (run) {
    out.push('', '## run 一侧', '')
    out.push(`- 阶段：${run.history.map((h) => h.stage).join(' → ') || '—'}${run.closedAt ? `（${run.closedAt} 收口）` : '（没收口）'}`)
    out.push(`- 回退：${run.rollbacks.length ? run.rollbacks.map((r) => `${r.from} → ${r.to}（${r.at ?? '—'}）`).join('；') : '没有'}`)
    if (run.reworkWindow) out.push(`- 返工窗口：${run.reworkWindow.from} 到 ${run.reworkWindow.to}，${minutes(run.reworkWindow.from, run.reworkWindow.to)} 分钟`)
  }
  return out.join('\n') + '\n'
}
