// 任务计划与车道制——门禁只记不拦的那一半（hooks/lib/tasks.mjs）：解析架构师写在 03-arch.md 里的「任务计划」，拿派发记录与写入记录对照，
// 拼推进出实现段时给项目经理的【任务】回传。纯函数，不读文件。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  TASK_ID_RE,
  ARCH_DOC,
  REVIEW_PATH_RE,
  taskIdOfDescription,
  parsePlan,
  writeLine,
  readWrites,
  compareTasks,
  renderTaskNotice,
} from '../hooks/lib/tasks.mjs'
import { implStageId } from '../hooks/lib/stages.mjs'
import { dispatchLine } from '../hooks/lib/completion.mjs'

const STAGES = JSON.parse(readFileSync(new URL('../stages.json', import.meta.url), 'utf8'))
const PRODUCERS = ['at-backend', 'at-frontend', 'at-ui', 'at-ios', 'at-android']

test('implStageId：插件自带的链里是 S5；空链回 null', () => {
  assert.equal(implStageId(STAGES), 'S5')
  assert.equal(implStageId({}), null)
  assert.equal(implStageId(null), null)
})

test('常量：任务号、架构方案的文件名、评审文件的路径', () => {
  assert.ok(TASK_ID_RE.test('T1') && TASK_ID_RE.test('T999'))
  assert.ok(!TASK_ID_RE.test('T0') && !TASK_ID_RE.test('T03') && !TASK_ID_RE.test('T1000'))
  assert.equal(ARCH_DOC, '03-arch.md')
  assert.ok(REVIEW_PATH_RE.test('05-review/T3.md'))
  assert.ok(REVIEW_PATH_RE.test('05-review/t3.md'), '折成小写之后的写法也认（Windows、macOS 上 norm() 会折小写）')
  assert.ok(!REVIEW_PATH_RE.test('05-review/x.md') && !REVIEW_PATH_RE.test('05-review/T3.md.bak') && !REVIEW_PATH_RE.test('a/05-review/T3.md'))
})

test('taskIdOfDescription：只认开头的 T 加一到三位数字，后面是空白、冒号或串尾', () => {
  assert.equal(taskIdOfDescription('T3 登录接口'), 'T3')
  assert.equal(taskIdOfDescription('T12：拆分'), 'T12')
  assert.equal(taskIdOfDescription('T3: x'), 'T3')
  assert.equal(taskIdOfDescription('T3'), 'T3')
  for (const bad of ['Task 3', 'T03 x', 'T1000 x', 'XT3 x', 'T3x', ' T3 x', null, 42, undefined]) {
    assert.equal(taskIdOfDescription(bad), null, String(bad))
  }
})

const PLAN = [
  '# 03 技术方案',
  '',
  '## 4. 落盘清单',
  '',
  '- `src/` 归 at-backend',
  '',
  '## 5. 任务计划',
  '',
  '### T1：用户模型',
  '',
  '- 车道：at-backend',
  '- 依赖：无',
  '- 文件：`src/models/user.ts`、`src/models/user.test.ts`',
  '- 接口：产出 `User` 类型',
  '- 点名的测试：`建用户`',
  '- 测试命令：`npm test`',
  '- 评审：要（T2 依赖它）',
  '',
  '#### T2: 登录接口',
  '',
  '- 车道: at-backend',
  '- 依赖: T1',
  '- 文件: ` ./src/api/login.ts `、`src\\api\\helpers/`',
  '- 评审: 不要',
  '',
  '### T3：看页面',
  '',
  '- 车道：at-ui',
  '- 依赖：T2',
  '- 文件：无（只更新实现记录）',
  '',
  '### T4：旧的拆分（已撤销）',
  '',
  '- 车道：at-frontend',
  '',
  '## 6. 覆盖表',
  '',
  '### T9：不在任务计划这一节里，不算',
].join('\n')

test('parsePlan：没有「任务计划」一节 → absent', () => {
  assert.deepEqual(parsePlan('# 方案\n\n## 落盘清单\n\n- x'), { status: 'absent' })
  assert.deepEqual(parsePlan(null), { status: 'absent' })
})

test('parsePlan：中英文冒号、### 与 ####、反引号里的空格与反斜杠、写「无」的文件、已撤销、节外的块', () => {
  const r = parsePlan(PLAN)
  assert.equal(r.status, 'ok')
  assert.deepEqual([...r.tasks.keys()], ['T1', 'T2', 'T3', 'T4'])
  assert.deepEqual(r.tasks.get('T1'), {
    id: 'T1', lane: 'at-backend', deps: [], files: ['src/models/user.ts', 'src/models/user.test.ts'], review: true, withdrawn: false,
  })
  assert.deepEqual(r.tasks.get('T2'), { id: 'T2', lane: 'at-backend', deps: ['T1'], files: ['src/api/login.ts', 'src/api/helpers'], review: false, withdrawn: false })
  assert.deepEqual(r.tasks.get('T3').files, [])
  assert.equal(r.tasks.get('T3').review, null)
  assert.equal(r.tasks.get('T4').withdrawn, true)
})

test('parsePlan：有这一节却没有任务块、任务号重复、没撤销的块缺车道或文件 → unparsable', () => {
  assert.equal(parsePlan('## 任务计划\n\n随便写点\n').status, 'unparsable')
  assert.equal(parsePlan('## 任务计划\n\n### T1：a\n- 车道：at-backend\n- 文件：无\n\n### T1：b\n- 车道：at-backend\n- 文件：无\n').status, 'unparsable')
  assert.equal(parsePlan('## 任务计划\n\n### T1：a\n- 文件：无\n').status, 'unparsable')
  assert.equal(parsePlan('## 任务计划\n\n### T1：a\n- 车道：at-backend\n').status, 'unparsable')
  assert.equal(typeof parsePlan('## 任务计划\n').reason, 'string')
})

test('dispatchLine 的 task 键：合规的任务号才写（T12 写、T03 与非字符串不写），缺省时与旧行同形', () => {
  const base = { at: 't', agentId: 'a1', toolUseId: null, role: 'at-backend', stage: 'S5', caller: 'at-architect', callerId: null, mode: 'background' }
  assert.equal(JSON.parse(dispatchLine({ ...base, task: 'T12' })).task, 'T12')
  for (const task of ['T03', 'T1000', 'x', 12, null, undefined]) {
    assert.equal(Object.hasOwn(JSON.parse(dispatchLine({ ...base, task })), 'task'), false, String(task))
  }
  assert.equal(dispatchLine(base), JSON.stringify({ kind: 'dispatch', at: 't', agent_id: 'a1', tool_use_id: null, role: 'at-backend', stage: 'S5', caller: 'at-architect', caller_id: null, mode: 'background' }))
})

test('writeLine 写的行 readWrites 认得；坏行、缺字段、agent_id 不合法的跳过', () => {
  const good = writeLine({ at: '2026-12-02T00:00:00.000Z', agentId: 'a1', role: 'at-backend', key: 'c:/p/src/a.ts', path: 'src/a.ts' })
  assert.deepEqual(JSON.parse(good), { kind: 'write', v: 1, at: '2026-12-02T00:00:00.000Z', agent_id: 'a1', role: 'at-backend', key: 'c:/p/src/a.ts', path: 'src/a.ts' })
  const rows = readWrites([good, 'not json', '{"kind":"write"}', JSON.stringify({ kind: 'write', v: 1, agent_id: 'bad id!', role: 'x', path: 'p', key: 'k', at: 't' })].join('\n'))
  assert.equal(rows.length, 1)
  assert.equal(rows[0].path, 'src/a.ts')
  assert.deepEqual(readWrites(null), [])
})

// 派发与写入的小工厂。时间用分钟数拼成 ISO 串，方便比先后。
const at = (min) => new Date(Date.UTC(2026, 11, 2, 0, min)).toISOString()
const d = (agentId, role, task, min, mode = 'background', stage = 'S5') =>
  ({ kind: 'dispatch', at: at(min), agent_id: agentId, role, stage, mode, ...(task ? { task } : {}) })
const w = (agentId, path, min = 0) => ({ at: at(min), agent_id: agentId, role: 'x', key: path, path })

function kindsOf(r) {
  return r.findings.map((f) => f.kind)
}
function cmp({ plan = PLAN, dispatches = [], stops = {}, writes = [] }) {
  return compareTasks({ plan: parsePlan(plan), dispatches, stopsAt: new Map(Object.entries(stops)), writes, implStageId: 'S5', producers: PRODUCERS })
}

test('compareTasks：都对得上时没有出入', () => {
  const r = cmp({
    dispatches: [d('a1', 'at-backend', 'T1', 0), d('a2', 'at-backend', 'T2', 10), d('a3', 'at-ui', 'T3', 20)],
    stops: { a1: at(5), a2: at(15), a3: at(25) },
    writes: [w('a1', 'src/models/user.ts'), w('a2', 'src/api/helpers/x.ts')],
  })
  assert.deepEqual(r.findings, [])
})

test('compareTasks：没派过、没带任务号、计划里没有的任务号、角色与车道不符', () => {
  const r = cmp({
    dispatches: [d('a1', 'at-backend', 'T1', 0), d('a2', 'at-backend', null, 10), d('a3', 'at-frontend', 'T7', 20), d('a4', 'at-frontend', 'T2', 30)],
    stops: { a1: at(5), a2: at(15), a3: at(25), a4: at(35) },
  })
  assert.deepEqual(r.findings.find((f) => f.kind === 'never-dispatched'), { kind: 'never-dispatched', task: 'T3' })
  assert.deepEqual(r.findings.find((f) => f.kind === 'no-task-id'), { kind: 'no-task-id', role: 'at-backend', agentId: 'a2' })
  assert.deepEqual(r.findings.find((f) => f.kind === 'unknown-task'), { kind: 'unknown-task', task: 'T7', role: 'at-frontend' })
  assert.deepEqual(r.findings.find((f) => f.kind === 'lane-mismatch'), { kind: 'lane-mismatch', task: 'T2', role: 'at-frontend', lane: 'at-backend' })
})

test('compareTasks：没带任务号只对实现段的产者报；不是实现段的派发不看', () => {
  const r = cmp({
    dispatches: [d('a1', 'at-backend', 'T1', 0), d('a2', 'at-backend', 'T2', 10), d('a3', 'at-ui', 'T3', 20), d('q1', 'at-qa', null, 30), d('x1', 'at-backend', null, 40, 'background', 'S6')],
    stops: { a1: at(5), a2: at(15), a3: at(25) },
  })
  assert.deepEqual(r.findings, [])
})

test('compareTasks：写了计划外的文件；目录条目盖住其下的路径、不盖住同名前缀', () => {
  const r = cmp({
    dispatches: [d('a1', 'at-backend', 'T1', 0), d('a2', 'at-backend', 'T2', 10), d('a3', 'at-ui', 'T3', 20)],
    stops: { a1: at(5), a2: at(15), a3: at(25) },
    writes: [w('a2', 'src/api/helpers/deep/x.ts'), w('a2', 'src/api/helpersx.ts')],
  })
  assert.deepEqual(r.findings, [{ kind: 'outside-files', task: 'T2', path: 'src/api/helpersx.ts' }])
})

const SHARED = '## 任务计划\n\n### T1：后端\n- 车道：at-backend\n- 文件：`package.json`、`src/`\n\n### T2：前端\n- 车道：at-frontend\n- 文件：`package.json`、`web/`\n'

test('compareTasks：两个任务都列了、先后写的同一个文件不报；时间窗重叠才报', () => {
  const seq = cmp({
    plan: SHARED,
    dispatches: [d('a1', 'at-backend', 'T1', 0), d('b1', 'at-frontend', 'T2', 10)],
    stops: { a1: at(5), b1: at(15) },
    writes: [w('a1', 'package.json', 1), w('b1', 'package.json', 11)],
  })
  assert.deepEqual(seq.findings, [])
  const overlap = cmp({
    plan: SHARED,
    dispatches: [d('a1', 'at-backend', 'T1', 0), d('b1', 'at-frontend', 'T2', 2)],
    stops: { a1: at(5), b1: at(15) },
    writes: [w('a1', 'package.json', 1), w('b1', 'package.json', 3)],
  })
  assert.deepEqual(overlap.findings, [{ kind: 'shared-file', path: 'package.json', tasks: ['T1', 'T2'] }])
})

test('compareTasks：一个任务没列、另一个列了的同一个文件，先后写也报（另一份 outside-files 照报）', () => {
  const r = cmp({
    plan: SHARED,
    dispatches: [d('a1', 'at-backend', 'T1', 0), d('b1', 'at-frontend', 'T2', 10)],
    stops: { a1: at(5), b1: at(15) },
    writes: [w('a1', 'web/index.ts', 1), w('b1', 'web/index.ts', 11)],
  })
  assert.deepEqual(kindsOf(r).sort(), ['outside-files', 'shared-file'])
})

test('compareTasks：同一条车道上两个任务的时间窗重叠 → lane-overlap；没停下的窗口到无穷', () => {
  const r = cmp({
    dispatches: [d('a1', 'at-backend', 'T1', 0), d('a2', 'at-backend', 'T2', 3), d('a3', 'at-ui', 'T3', 20)],
    stops: { a2: at(8), a3: at(25) },
  })
  assert.deepEqual(r.findings, [{ kind: 'lane-overlap', lane: 'at-backend', tasks: ['T1', 'T2'] }])
})

test('compareTasks：前台派发没有开始时刻——那条车道只出一条 lane-overlap-unchecked，不报 lane-overlap', () => {
  const r = cmp({
    dispatches: [d('a1', 'at-backend', 'T1', 0, 'foreground'), d('a2', 'at-backend', 'T2', 3, 'foreground'), d('a3', 'at-ui', 'T3', 20)],
    stops: { a1: at(0), a2: at(3), a3: at(25) },
  })
  assert.deepEqual(r.findings, [{ kind: 'lane-overlap-unchecked', lane: 'at-backend' }])
})

test('compareTasks：撤销的任务——旧派发不报计划里没有的任务号，它自己也不报没派过', () => {
  const r = cmp({
    dispatches: [d('a0', 'at-frontend', 'T4', 0), d('a1', 'at-backend', 'T1', 10), d('a2', 'at-backend', 'T2', 20), d('a3', 'at-ui', 'T3', 30)],
    stops: { a0: at(5), a1: at(15), a2: at(25), a3: at(35) },
  })
  assert.deepEqual(r.findings, [])
})

test('compareTasks：计划不是 ok 时不对照', () => {
  assert.deepEqual(compareTasks({ plan: { status: 'absent' }, dispatches: [d('a1', 'at-backend', null, 0)], stopsAt: new Map(), writes: [], implStageId: 'S5', producers: PRODUCERS }).findings, [])
})

test('renderTaskNotice：没有出入、有出入、解析不出三种说法', () => {
  const okText = renderTaskNotice({ status: 'ok', findings: [] })
  assert.ok(okText.startsWith('【任务】'))
  assert.ok(okText.includes('和任务计划对得上'))
  const bad = renderTaskNotice({ status: 'ok', findings: [{ kind: 'never-dispatched', task: 'T3' }, { kind: 'outside-files', task: 'T2', path: 'src/x.ts' }] })
  assert.ok(bad.startsWith('【任务】'))
  assert.ok(bad.includes('"src/x.ts"'), bad)
  assert.ok(bad.indexOf('"T3"') < bad.indexOf('"T2"'), '按 kind 的顺序列')
  const un = renderTaskNotice({ status: 'unparsable', reason: '没有任务块' })
  assert.ok(un.includes('这一次没有核'))
})
