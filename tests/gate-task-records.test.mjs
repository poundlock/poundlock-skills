// 任务计划与车道制——门禁只记不拦（docs/109）：实现段里的派发行记下 description 开头的任务号；完整一趟里子代理写项目文件，落盘之后记进
// runs/<id>/writes.jsonl。微调不记（它有自己的认领记录），主线程不记，.poundlock/ 下的不记。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { run, decisionOf, GATE } from './helpers/gate-runner.mjs'
import { reworkFromHistory } from '../hooks/lib/state.mjs'
import { ownerRecord } from '../hooks/lib/owner.mjs'
import { dispatchLine } from '../hooks/lib/completion.mjs'
import { readWrites } from '../hooks/lib/tasks.mjs'

const NL = String.fromCharCode(10)
const AT = '2026-12-02T10:00:00Z'
const H = (...ids) => ids.map((stage) => ({ stage, at: AT }))
const DOC = (title) => '# ' + title + NL + NL + '内容' + NL
const PROJECT = { paths: { 'at-frontend': ['web/'], 'at-backend': ['api/'] }, available_roles: ['at-frontend', 'at-backend'] }
const FULL = ['S1', 'S2', 'S3', 'S4', 'S5']

function stateOf(id, { mode, stage, history }) {
  return {
    run_id: id,
    ...(mode ? { mode } : {}),
    stage,
    contract_sha: 'PENDING',
    roster: [],
    stage_roles: {},
    trimmed: {},
    artifacts: {},
    rework: reworkFromHistory(history),
    rework_base: {},
    never_invoked: [],
    escalations: [],
    closed_at: null,
    history,
  }
}

/** 一个项目、一趟 run：mode 为 'tweak' 时是微调（没有 current-run），否则是完整的一趟（current-run 指着它）。 */
function withRun({ mode = null, stage = 'S5', dispatches = [] }, body) {
  const projectDir = realpathSync(mkdtempSync(join(tmpdir(), 'poundlock-tasks-')))
  try {
    const base = join(projectDir, '.poundlock')
    const dir = join(base, 'runs', 'r1')
    mkdirSync(dir, { recursive: true })
    writeFileSync(join(base, 'project.json'), JSON.stringify(PROJECT))
    if (mode !== 'tweak') writeFileSync(join(base, 'current-run'), 'r1')
    const history = mode === 'tweak' ? H('S1', 'S4', 'S5') : H(...FULL.slice(0, FULL.indexOf(stage) + 1))
    writeFileSync(join(dir, 'state.json'), JSON.stringify(stateOf('r1', { mode, stage, history }), null, 2))
    writeFileSync(join(dir, 'owner.json'), JSON.stringify(ownerRecord({ sessionId: 's-1', at: AT, via: 'create' })))
    const command = mode === 'tweak' ? 'at-tweak' : 'at'
    writeFileSync(
      join(dir, 'user-words.json'),
      JSON.stringify({ at: AT, session_id: 's-1', args: '改 r1', source: 'command', command, runs_before: [], binding: null, bound: 'r1', dropped: null, bound_at: AT }),
    )
    for (const name of ['00-contract.md', '01-prd.md', '03-arch.md', '04-dispatch.md']) writeFileSync(join(dir, name), DOC(name))
    if (dispatches.length) {
      writeFileSync(
        join(dir, 'dispatches.jsonl'),
        dispatches.map((d) => dispatchLine({ at: AT, agentId: d.agent_id, toolUseId: null, role: d.role, stage: d.stage ?? stage, caller: d.caller ?? 'at-pm', callerId: null, mode: 'background' })).join(NL) + NL,
      )
    }
    return body(projectDir, dir)
  } finally {
    rmSync(projectDir, { recursive: true, force: true })
  }
}

const readText = (file) => {
  try {
    return readFileSync(file, 'utf8')
  } catch {
    return ''
  }
}
const dispatchRows = (dir) =>
  readText(join(dir, 'dispatches.jsonl'))
    .split(NL)
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l))
const denied = (out) => decisionOf(out.stdout)?.permissionDecision === 'deny'

/** 架构师（a-arch，已在派发记录里）后台派一个执行角色返回的那一刻（H5a）。 */
function archDispatches(projectDir, target, description, agentId) {
  return run(
    'deliverable',
    {
      hook_event_name: 'PostToolUse',
      tool_name: 'Agent',
      agent_type: 'poundlock:at-architect',
      agent_id: 'a-arch',
      session_id: 's-1',
      tool_use_id: 'tu-' + agentId,
      tool_input: { subagent_type: 'poundlock:' + target, description, prompt: 'x' },
      tool_response: { status: 'async_launched', agentId },
    },
    GATE,
    projectDir,
  )
}

/** 一次真实的写入：H3 放行之后落盘，再跑账本（PostToolUse）。who：{ role, agentId } 的子代理或 { pm: true } 的主线程。 */
function land(projectDir, file, who) {
  const input = { hook_event_name: 'PreToolUse', tool_name: 'Write', session_id: 's-1', tool_input: { file_path: file, content: 'x' } }
  input.agent_type = who.pm ? 'poundlock:at-pm' : 'poundlock:' + who.role
  if (who.agentId) input.agent_id = who.agentId
  const pre = run('writepath', input, GATE, projectDir)
  if (denied(pre)) return pre
  mkdirSync(join(file, '..'), { recursive: true })
  writeFileSync(file, 'x')
  run('ledger', { ...input, hook_event_name: 'PostToolUse' }, GATE, projectDir)
  return pre
}

const ARCH = { agent_id: 'a-arch', role: 'at-architect' }

test('实现段里架构师派执行角色：description 以任务号开头的，派发行记下 task', () => {
  withRun({ dispatches: [ARCH] }, (p, dir) => {
    archDispatches(p, 'at-backend', 'T3 登录接口', 'a9')
    const row = dispatchRows(dir).find((r) => r.agent_id === 'a9')
    assert.ok(row, '派发行记下了')
    assert.equal(row.task, 'T3')
  })
})

test('description 开头没有任务号的，派发行没有 task 键；不在实现段派的也没有', () => {
  withRun({ dispatches: [ARCH] }, (p, dir) => {
    archDispatches(p, 'at-backend', '登录接口', 'a9')
    const row = dispatchRows(dir).find((r) => r.agent_id === 'a9')
    assert.ok(row)
    assert.equal(Object.hasOwn(row, 'task'), false)
  })
  withRun({ stage: 'S3', dispatches: [] }, (p, dir) => {
    run(
      'deliverable',
      {
        hook_event_name: 'PostToolUse', tool_name: 'Agent', agent_type: 'poundlock:at-pm', session_id: 's-1', tool_use_id: 'tu-x',
        tool_input: { subagent_type: 'poundlock:at-architect', description: 'T1 方案', prompt: 'x' }, tool_response: { status: 'async_launched', agentId: 'a8' },
      },
      GATE,
      p,
    )
    const row = dispatchRows(dir).find((r) => r.agent_id === 'a8')
    assert.ok(row)
    assert.equal(Object.hasOwn(row, 'task'), false)
  })
})

test('实现段里项目经理派架构师、description 带任务号（例如点名返工的任务）：派发行不记 task——只给实现段的产者与评审对象记', () => {
  withRun({ dispatches: [] }, (p, dir) => {
    run(
      'deliverable',
      {
        hook_event_name: 'PostToolUse', tool_name: 'Agent', agent_type: 'poundlock:at-pm', session_id: 's-1', tool_use_id: 'tu-arch',
        tool_input: { subagent_type: 'poundlock:at-architect', description: 'T3 返工', prompt: 'x' }, tool_response: { status: 'async_launched', agentId: 'a7' },
      },
      GATE,
      p,
    )
    const row = dispatchRows(dir).find((r) => r.agent_id === 'a7')
    assert.ok(row)
    assert.equal(Object.hasOwn(row, 'task'), false)
  })
})

test('完整一趟里子代理写项目文件：落盘之后 writes.jsonl 多一行（v: 1、相对路径、key 不随写法变）', () => {
  withRun({ dispatches: [ARCH, { agent_id: 'a9', role: 'at-backend', caller: 'at-architect' }] }, (p, dir) => {
    assert.equal(denied(land(p, join(p, 'api', 'a.ts'), { role: 'at-backend', agentId: 'a9' })), false)
    land(p, p + '/api/./a.ts', { role: 'at-backend', agentId: 'a9' })
    const rows = readWrites(readText(join(dir, 'writes.jsonl')))
    assert.equal(rows.length, 2)
    assert.equal(rows[0].path, 'api/a.ts')
    assert.equal(rows[0].agent_id, 'a9')
    assert.equal(rows[0].role, 'at-backend')
    assert.equal(rows[0].key, rows[1].key)
    assert.equal(JSON.parse(readText(join(dir, 'writes.jsonl')).split(NL)[0]).v, 1)
  })
})

test('微调里同样的写入不记 writes.jsonl；主线程写项目文件、子代理写 .poundlock/ 下的都不记', () => {
  withRun({ mode: 'tweak', dispatches: [{ agent_id: 'a9', role: 'at-backend' }] }, (p, dir) => {
    land(p, join(p, 'api', 'a.ts'), { role: 'at-backend', agentId: 'a9' })
    assert.equal(readText(join(dir, 'writes.jsonl')), '')
    assert.match(readText(join(dir, 'claims.jsonl')), /a\.ts/, '微调的认领照旧记')
  })
  withRun({ dispatches: [ARCH, { agent_id: 'a9', role: 'at-backend', caller: 'at-architect' }] }, (p, dir) => {
    land(p, join(p, 'README.md'), { pm: true })
    land(p, join(dir, '05-impl', 'at-backend.md'), { role: 'at-backend', agentId: 'a9' })
    assert.equal(readText(join(dir, 'writes.jsonl')), '')
  })
})

test('writes.jsonl 是门禁专属文件：任何人 Write 它都被拒', () => {
  withRun({ dispatches: [ARCH, { agent_id: 'a9', role: 'at-backend', caller: 'at-architect' }] }, (p, dir) => {
    for (const who of [{ pm: true }, { role: 'at-backend', agentId: 'a9' }]) {
      const input = { hook_event_name: 'PreToolUse', tool_name: 'Write', session_id: 's-1', tool_input: { file_path: join(dir, 'writes.jsonl'), content: 'x' } }
      input.agent_type = who.pm ? 'poundlock:at-pm' : 'poundlock:' + who.role
      if (who.agentId) input.agent_id = who.agentId
      assert.equal(denied(run('writepath', input, GATE, p)), true, JSON.stringify(who))
    }
  })
})
