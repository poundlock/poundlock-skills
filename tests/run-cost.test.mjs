// 一趟 run 的开销量法（scripts/lib/run-cost.mjs）：用造出来的小转录核口径——同一条消息拆成几行时取最后一行的 usage、上下文怎么算、
// 最大的工具结果与读图怎么数、门禁拒绝怎么归类、回退与返工窗口、H5b 拦回几次。不用真转录。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { summarizeTranscript, readMeta, summarizeRun, renderReport } from '../scripts/lib/run-cost.mjs'

const line = (v) => JSON.stringify(v)
const usage = (input, create, read, output) => ({ input_tokens: input, cache_creation_input_tokens: create, cache_read_input_tokens: read, output_tokens: output })
const asst = (id, at, u, content = [{ type: 'text', text: 'x' }]) => line({ type: 'assistant', timestamp: at, message: { id, usage: u, content } })
const result = (at, toolUseId, content, isError = false) =>
  line({ type: 'user', timestamp: at, message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: toolUseId, content, is_error: isError }] } })

const TRANSCRIPT = [
  // m1 拆成两行：第一行的 usage 是半截的，取最后一行
  asst('m1', '2026-12-02T10:00:00.000Z', usage(2, 100, 0, 1), [{ type: 'thinking', thinking: '' }]),
  asst('m1', '2026-12-02T10:00:01.000Z', usage(2, 1000, 0, 50), [{ type: 'tool_use', id: 'tu1', name: 'Read', input: {} }]),
  result('2026-12-02T10:00:02.000Z', 'tu1', 'a'.repeat(300)),
  asst('m2', '2026-12-02T10:01:00.000Z', usage(1, 200, 1000, 20), [{ type: 'tool_use', id: 'tu2', name: 'Write', input: {} }]),
  result('2026-12-02T10:01:01.000Z', 'tu2', [{ type: 'text', text: 'poundlock H3 写路径隔离：不得写 x' }], true),
  asst('m3', '2026-12-02T10:02:00.000Z', usage(1, 0, 1500, 30), [{ type: 'tool_use', id: 'tu3', name: 'Read', input: {} }]),
  result('2026-12-02T10:02:01.000Z', 'tu3', [{ type: 'image', source: {} }, { type: 'text', text: 'bb' }]),
  'not json',
  line({ type: 'user', timestamp: '2026-12-02T10:03:00.000Z', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'tu9', content: 'poundlock H3 写路径隔离：又一次', is_error: true }] } }),
].join('\n')

test('summarizeTranscript：同一条消息拆成几行取最后一行的 usage；轮数按消息数', () => {
  const s = summarizeTranscript(TRANSCRIPT)
  assert.equal(s.turns, 3)
  assert.deepEqual(s.tokens, { input: 4, cacheCreate: 1200, cacheRead: 2500, output: 100 })
})

test('summarizeTranscript：上下文 = 新输入 + 写缓存 + 读缓存；开局是第一条消息的、最大取各条最大', () => {
  const s = summarizeTranscript(TRANSCRIPT)
  assert.equal(s.startContext, 1002)
  assert.equal(s.maxContext, 1501)
})

test('summarizeTranscript：最大的工具结果按字符数排、带工具名；读图按图片块数；起止时间', () => {
  const s = summarizeTranscript(TRANSCRIPT)
  assert.deepEqual(s.biggestResults[0], { tool: 'Read', chars: 300 })
  assert.equal(s.imageReads, 1)
  assert.equal(s.startedAt, '2026-12-02T10:00:00.000Z')
  assert.equal(s.endedAt, '2026-12-02T10:03:00.000Z')
})

test('summarizeTranscript：门禁拒绝按「poundlock <名字>：」归类，只数 is_error 的结果', () => {
  assert.deepEqual(summarizeTranscript(TRANSCRIPT).gateDenials, { 'H3 写路径隔离': 2 })
})

test('summarizeTranscript：空的、读不出的给零', () => {
  const s = summarizeTranscript(null)
  assert.equal(s.turns, 0)
  assert.equal(s.startContext, null)
  assert.deepEqual(s.biggestResults, [])
})

test('readMeta：agentType 剥掉插件前缀；读不出给 null', () => {
  assert.deepEqual(readMeta(JSON.stringify({ agentType: 'poundlock:at-backend', description: 'T3 登录接口' })), { role: 'at-backend', description: 'T3 登录接口' })
  assert.deepEqual(readMeta('{'), { role: null, description: null })
})

const ORDER = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S7', 'S8']
const STATE = JSON.stringify({
  closed_at: null,
  history: ['S1', 'S2', 'S3', 'S4', 'S5', 'S6', 'S5', 'S6', 'S7'].map((stage, i) => ({ stage, at: `2026-12-02T1${i}:00:00.000Z` })),
})
const DISPATCHES = [
  line({ kind: 'dispatch', agent_id: 'a1', role: 'at-backend', stage: 'S5' }),
  line({ kind: 'stop', agent_id: 'a1', role: 'at-backend', stage: 'S5', outcome: 'block' }),
  line({ kind: 'stop', agent_id: 'a1', role: 'at-backend', stage: 'S5', outcome: 'block' }),
  line({ kind: 'stop', agent_id: 'a1', role: 'at-backend', stage: 'S5', outcome: 'pass' }),
  'garbage',
].join('\n')

test('summarizeRun：回退是段在链上往回走的那一条；返工窗口从第一次回退到最后一条 history；H5b 拦回按 block 数', () => {
  const r = summarizeRun({ stateText: STATE, dispatchesText: DISPATCHES, stageOrder: ORDER })
  assert.deepEqual(r.rollbacks, [{ from: 'S6', to: 'S5', at: '2026-12-02T16:00:00.000Z' }])
  assert.deepEqual(r.reworkWindow, { from: '2026-12-02T16:00:00.000Z', to: '2026-12-02T18:00:00.000Z' })
  assert.deepEqual(r.blocksByAgent, { a1: 2 })
  assert.equal(r.roleOf.a1, 'at-backend')
})

test('summarizeRun：读不出的 state 与派发记录给空', () => {
  const r = summarizeRun({ stateText: '{', dispatchesText: null, stageOrder: ORDER })
  assert.deepEqual(r.rollbacks, [])
  assert.equal(r.reworkWindow, null)
  assert.deepEqual(r.blocksByAgent, {})
})

test('renderReport：合计、每个会话一行、门禁拒绝与 H5b 拦回、run 一侧；不带转录正文', () => {
  const stats = summarizeTranscript(TRANSCRIPT)
  const run = summarizeRun({ stateText: STATE, dispatchesText: DISPATCHES, stageOrder: ORDER })
  const md = renderReport({ agents: [{ name: '主会话', role: null, agentId: null, stats }, { name: 'a1', role: 'at-backend', agentId: 'a1', stats }], run })
  assert.match(md, /合计：2 个会话/)
  assert.match(md, /\| a1 \| at-backend \|/)
  assert.match(md, /H3 写路径隔离 2/)
  assert.match(md, /\| 2 \|\n/, 'a1 被 H5b 拦回 2 次')
  assert.match(md, /回退：S6 → S5/)
  assert.ok(!md.includes('aaaa'), '不打印工具结果的正文')
})
