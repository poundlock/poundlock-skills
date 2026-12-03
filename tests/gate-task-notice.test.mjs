// 任务计划与车道制——推进出实现段时的【任务】（docs/109）：项目经理推进出实现段的那一次写 state.json，账本拿 03-arch.md 的任务计划对照派发记录与
// 写入记录，把出入说给项目经理。只报不拦：任何情形都不拒、退出码 0；没有任务计划不说话；同一段里再写 state.json 不重复说。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { run, GATE } from './helpers/gate-runner.mjs'
import { reworkFromHistory } from '../hooks/lib/state.mjs'
import { ownerRecord } from '../hooks/lib/owner.mjs'
import { dispatchLine, stopLine } from '../hooks/lib/completion.mjs'
import { writeLine } from '../hooks/lib/tasks.mjs'

const NL = String.fromCharCode(10)
const AT = '2026-12-02T10:00:00Z'
const T = (min) => new Date(Date.UTC(2026, 11, 2, 10, min)).toISOString()
const H = (...ids) => ids.map((stage) => ({ stage, at: AT }))
const DOC = (title) => '# ' + title + NL + NL + '内容' + NL
const PROJECT = { paths: { 'at-frontend': ['web/'], 'at-backend': ['api/'] }, available_roles: ['at-frontend', 'at-backend'] }
const CHAIN = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6']

function stateAt(stage) {
  const history = H(...CHAIN.slice(0, CHAIN.indexOf(stage) + 1))
  return {
    run_id: 'r1', stage, contract_sha: 'PENDING', roster: [], stage_roles: {}, trimmed: {}, artifacts: {}, rework: reworkFromHistory(history),
    rework_base: {}, never_invoked: [], escalations: [], closed_at: null, history,
  }
}

const PLAN = [
  '# 03 方案', '', '## 5. 任务计划', '',
  '### T1：登录接口', '- 车道：at-backend', '- 依赖：无', '- 文件：`api/login.ts`', '- 评审：要', '',
  '### T2：登录页', '- 车道：at-frontend', '- 依赖：T1', '- 文件：`web/login.tsx`', '- 评审：不要', '',
].join(NL)

/** 一趟停在 S5 的完整 run：delivered.json 记着 S5；arch 是 03-arch.md 的原文；dispatches / stops / writes 是三份记录的行。 */
function withRun({ arch = PLAN, dispatches = [], stops = [], writes = [], writesRaw = null, delivered = 'S5' }, body) {
  const projectDir = realpathSync(mkdtempSync(join(tmpdir(), 'poundlock-tnotice-')))
  try {
    const base = join(projectDir, '.poundlock')
    const dir = join(base, 'runs', 'r1')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(base, 'project.json'), JSON.stringify(PROJECT))
    writeFileSync(join(base, 'current-run'), 'r1')
    writeFileSync(join(dir, 'state.json'), JSON.stringify(stateAt('S5'), null, 2))
    writeFileSync(join(dir, 'owner.json'), JSON.stringify(ownerRecord({ sessionId: 's-1', at: AT, via: 'create' })))
    writeFileSync(
      join(dir, 'user-words.json'),
      JSON.stringify({ at: AT, session_id: 's-1', args: '改 r1', source: 'command', command: 'at', runs_before: [], binding: null, bound: 'r1', dropped: null, bound_at: AT }),
    )
    for (const name of ['00-contract.md', '01-prd.md', '03-alignment.md', '04-dispatch.md']) writeFileSync(join(dir, name), DOC(name))
    writeFileSync(join(dir, '03-arch.md'), arch)
    if (delivered) writeFileSync(join(dir, 'delivered.json'), JSON.stringify({ stage: delivered, products: {} }))
    const log = [
      ...dispatches.map((d) => dispatchLine({ at: d.at, agentId: d.agent_id, toolUseId: null, role: d.role, stage: 'S5', caller: 'at-architect', callerId: 'a-arch', mode: 'background', task: d.task ?? null })),
      ...stops.map((s) => stopLine({ at: s.at, agentId: s.agent_id, role: s.role, stage: 'S5', outcome: 'pass' })),
    ]
    if (log.length) writeFileSync(join(dir, 'dispatches.jsonl'), log.join(NL) + NL)
    const wl = writesRaw ?? writes.map((w) => writeLine({ at: w.at, agentId: w.agent_id, role: w.role, key: w.path, path: w.path })).join(NL)
    if (wl) writeFileSync(join(dir, 'writes.jsonl'), wl + NL)
    return body(projectDir, dir)
  } finally {
    rmSync(projectDir, { recursive: true, force: true })
  }
}

/** 项目经理写一份 stage 为 to 的 state.json：先落盘，再跑账本（PostToolUse）。 */
function pmWritesState(projectDir, dir, to) {
  const file = join(dir, 'state.json')
  const content = JSON.stringify(stateAt(to), null, 2)
  writeFileSync(file, content)
  return run(
    'ledger',
    { hook_event_name: 'PostToolUse', tool_name: 'Write', agent_type: 'poundlock:at-pm', session_id: 's-1', tool_input: { file_path: file, content } },
    GATE,
    projectDir,
  )
}
const ctxText = (out) => (out.stdout.trim() ? JSON.parse(out.stdout).hookSpecificOutput?.additionalContext ?? '' : '')

const BOTH = {
  dispatches: [{ agent_id: 'b1', role: 'at-backend', task: 'T1', at: T(0) }],
  stops: [{ agent_id: 'b1', role: 'at-backend', at: T(5) }],
  writes: [{ agent_id: 'b1', role: 'at-backend', path: 'api/other.ts', at: T(1) }],
}

test('推进出实现段：回传【任务】，列出没派过的 T2 与 T1 写的计划外文件；不拒、退出码 0', () => {
  withRun(BOTH, (p, dir) => {
    const out = pmWritesState(p, dir, 'S6')
    assert.equal(out.status, 0)
    const text = ctxText(out)
    assert.match(text, /【任务】/)
    assert.match(text, /"T2"[^\n]*一次都没派过/)
    assert.match(text, /"T1"[^\n]*"api\/other\.ts"/)
  })
})

test('都对得上时说一句「和任务计划对得上」', () => {
  withRun(
    {
      dispatches: [{ agent_id: 'b1', role: 'at-backend', task: 'T1', at: T(0) }, { agent_id: 'f1', role: 'at-frontend', task: 'T2', at: T(10) }],
      stops: [{ agent_id: 'b1', role: 'at-backend', at: T(5) }, { agent_id: 'f1', role: 'at-frontend', at: T(15) }],
      writes: [{ agent_id: 'b1', role: 'at-backend', path: 'api/login.ts', at: T(1) }, { agent_id: 'f1', role: 'at-frontend', path: 'web/login.tsx', at: T(11) }],
    },
    (p, dir) => {
      assert.match(ctxText(pmWritesState(p, dir, 'S6')), /【任务】[^\n]*和任务计划对得上/)
    },
  )
})

test('同一段里再写一次 state.json：不再回传【任务】（交付快照已经记着 S6）', () => {
  withRun(BOTH, (p, dir) => {
    pmWritesState(p, dir, 'S6')
    assert.doesNotMatch(ctxText(pmWritesState(p, dir, 'S6')), /【任务】/)
  })
})

test('还在实现段里写 state.json、或者从实现段回退到更早的段：不回传【任务】', () => {
  withRun(BOTH, (p, dir) => {
    assert.doesNotMatch(ctxText(pmWritesState(p, dir, 'S5')), /【任务】/)
  })
  withRun(BOTH, (p, dir) => {
    assert.doesNotMatch(ctxText(pmWritesState(p, dir, 'S3')), /【任务】/)
  })
})

test('03-arch.md 里没有「任务计划」一节（升级之前建的一趟）：推进时不说话', () => {
  withRun({ ...BOTH, arch: DOC('03 方案') }, (p, dir) => {
    const out = pmWritesState(p, dir, 'S6')
    assert.equal(out.status, 0)
    assert.doesNotMatch(ctxText(out), /【任务】/)
  })
})

test('有「任务计划」一节、却没有任务块：【任务】说这一次没有核', () => {
  withRun({ ...BOTH, arch: '# 方案' + NL + NL + '## 任务计划' + NL + NL + '还没写' + NL }, (p, dir) => {
    assert.match(ctxText(pmWritesState(p, dir, 'S6')), /【任务】[^\n]*这一次没有核/)
  })
})

test('writes.jsonl 里混着坏行：跳过坏行，照常出【任务】，退出码 0', () => {
  const good = writeLine({ at: T(1), agentId: 'b1', role: 'at-backend', key: 'api/other.ts', path: 'api/other.ts' })
  withRun({ ...BOTH, writesRaw: ['not json', '{"kind":"write"}', good, '[]'].join(NL) }, (p, dir) => {
    const out = pmWritesState(p, dir, 'S6')
    assert.equal(out.status, 0)
    assert.match(ctxText(out), /"api\/other\.ts"/)
  })
})
