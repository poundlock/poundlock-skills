// 任务计划与车道制——给 at-qa 的任务评审开的口子（docs/109），经门禁子进程核：架构师在实现段派 at-qa 放行、不发「不是当前阶段的执行者」那一格；
// 在 S6 派拒；at-qa 在实现段写得了 runs/<id>/05-review/T<号>.md，别的名字、别的段、别的角色都写不了。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { run, decisionOf, GATE } from './helpers/gate-runner.mjs'
import { reworkFromHistory } from '../hooks/lib/state.mjs'
import { ownerRecord } from '../hooks/lib/owner.mjs'
import { dispatchLine } from '../hooks/lib/completion.mjs'
import { sha256OfContract } from '../hooks/lib/contract-hash.mjs'

const NL = String.fromCharCode(10)
const AT = '2026-12-02T10:00:00Z'
const H = (...ids) => ids.map((stage) => ({ stage, at: AT }))
const DOC = (title) => '# ' + title + NL + NL + '内容' + NL
const PROJECT = { paths: { 'at-frontend': ['web/'], 'at-backend': ['api/'] }, available_roles: ['at-frontend', 'at-backend', 'at-qa'] }
const CHAIN = ['S1', 'S2', 'S3', 'S4', 'S5', 'S6']

function withRun(stage, body) {
  const projectDir = realpathSync(mkdtempSync(join(tmpdir(), 'poundlock-review-')))
  try {
    const base = join(projectDir, '.poundlock')
    const dir = join(base, 'runs', 'r1')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(base, 'project.json'), JSON.stringify(PROJECT))
    writeFileSync(join(base, 'current-run'), 'r1')
    const history = H(...CHAIN.slice(0, CHAIN.indexOf(stage) + 1))
    const state = {
      run_id: 'r1', stage, contract_sha: sha256OfContract(Buffer.from(DOC('00-contract.md'))), roster: [], stage_roles: {}, trimmed: {}, artifacts: {}, rework: reworkFromHistory(history),
      rework_base: {}, never_invoked: [], escalations: [], closed_at: null, history,
    }
    writeFileSync(join(dir, 'state.json'), JSON.stringify(state, null, 2))
    writeFileSync(join(dir, 'owner.json'), JSON.stringify(ownerRecord({ sessionId: 's-1', at: AT, via: 'create' })))
    for (const name of ['00-contract.md', '01-prd.md', '03-arch.md', '03-alignment.md', '04-dispatch.md']) writeFileSync(join(dir, name), DOC(name))
    const line = (agentId, role, caller) => dispatchLine({ at: AT, agentId, toolUseId: null, role, stage, caller, callerId: null, mode: 'background' })
    writeFileSync(join(dir, 'dispatches.jsonl'), [line('a-arch', 'at-architect', 'at-pm'), line('q1', 'at-qa', 'at-architect'), line('b1', 'at-backend', 'at-architect')].join(NL) + NL)
    return body(projectDir, dir)
  } finally {
    rmSync(projectDir, { recursive: true, force: true })
  }
}

const archToQa = (check, event = 'PreToolUse', extra = {}) => ({
  hook_event_name: event,
  tool_name: 'Agent',
  agent_type: 'poundlock:at-architect',
  agent_id: 'a-arch',
  session_id: 's-1',
  tool_use_id: 'tu-q2',
  tool_input: { subagent_type: 'poundlock:at-qa', description: 'T3 任务评审', prompt: 'x' },
  ...extra,
})
const write = (projectDir, file, role, agentId) =>
  run(
    'writepath',
    { hook_event_name: 'PreToolUse', tool_name: 'Write', agent_type: 'poundlock:' + role, agent_id: agentId, session_id: 's-1', tool_input: { file_path: file, content: 'x' } },
    GATE,
    projectDir,
  )
const denied = (out) => decisionOf(out.stdout)?.permissionDecision === 'deny'
const reasonOf = (out) => decisionOf(out.stdout)?.permissionDecisionReason ?? ''
const ctxText = (out) => (out.stdout.trim() ? JSON.parse(out.stdout).hookSpecificOutput?.additionalContext ?? '' : '')

test('实现段里架构师派 at-qa 做任务评审：派发白名单与就绪门禁都放行', () => {
  withRun('S5', (p) => {
    for (const check of ['delegation', 'readiness']) {
      const out = run(check, archToQa(check), GATE, p)
      assert.equal(denied(out), false, `${check}：${reasonOf(out)}`)
    }
  })
})

test('实现段里架构师派出 at-qa 返回的那一刻：不发「不是当前阶段的执行者」那一格', () => {
  withRun('S5', (p) => {
    const out = run('deliverable', archToQa('deliverable', 'PostToolUse', { tool_response: { status: 'async_launched', agentId: 'q2' } }), GATE, p)
    assert.doesNotMatch(ctxText(out), /不是当前阶段/)
  })
})

test('S6 里架构师派 at-qa：派发白名单拒，理由说只用于实现段里的任务评审', () => {
  withRun('S6', (p) => {
    const out = run('delegation', archToQa('delegation'), GATE, p)
    assert.equal(denied(out), true)
    assert.match(reasonOf(out), /任务评审/)
  })
})

test('at-qa 在实现段写 05-review/T3.md 放行；写 05-review/x.md、在 S6 写、at-backend 写，都拒', () => {
  withRun('S5', (p, dir) => {
    assert.equal(denied(write(p, join(dir, '05-review', 'T3.md'), 'at-qa', 'q1')), false)
    assert.equal(denied(write(p, join(dir, '05-review', 'x.md'), 'at-qa', 'q1')), true)
    assert.equal(denied(write(p, join(dir, '05-review', 'T3.md'), 'at-backend', 'b1')), true)
  })
  withRun('S6', (p, dir) => {
    assert.equal(denied(write(p, join(dir, '05-review', 'T3.md'), 'at-qa', 'q1')), true)
  })
})
