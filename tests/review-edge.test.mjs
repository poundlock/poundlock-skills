// 任务计划与车道制——评审边（docs/109）：架构师派 at-qa 做任务评审，走花名册里单独的 can_review_with 键、只在实现段认；派发边 can_delegate_to 不动，
// 所以按派发边算触达的判定（hasWorkIn、按派发者选段、reach.json）一处不变——架构师在 S6 仍然不算有活的人。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { decideDelegation } from '../hooks/lib/decide.mjs'
import { computeReach } from '../hooks/lib/reach.mjs'
import { hasWorkIn } from '../hooks/lib/redo.mjs'
import { parseAgentAllowlist } from '../hooks/lib/frontmatter.mjs'

const read = (rel) => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8')
const ROSTER = JSON.parse(read('roster.json'))
const STAGES = JSON.parse(read('stages.json'))
const strip = (n) => n.replace(/^poundlock:/, '')

const archDispatch = (target, extra = {}) => ({
  hook_event_name: 'PreToolUse',
  tool_name: 'Agent',
  agent_type: 'poundlock:at-architect',
  agent_id: 'a-arch',
  tool_input: { subagent_type: `poundlock:${target}`, description: 'T3 评审', prompt: 'x', ...extra },
})

test('花名册：只有 at-architect 有 can_review_with，恰好是 [at-qa]；里面没有 at-pm、at-outsider', () => {
  const holders = Object.keys(ROSTER).filter((k) => Object.hasOwn(ROSTER[k], 'can_review_with'))
  assert.deepEqual(holders, ['at-architect'])
  assert.deepEqual(ROSTER['at-architect'].can_review_with, ['at-qa'])
  assert.ok(!ROSTER['at-architect'].can_delegate_to.includes('at-qa'), '评审边不进派发边')
})

test('评审边在实现段里放行（reviewOk）', () => {
  assert.equal(decideDelegation(archDispatch('at-qa'), ROSTER, { reviewOk: true }).decision, 'allow')
})

test('评审边不在实现段（或读不出在哪一段）时拒，理由说只用于实现段里的任务评审', () => {
  for (const opts of [{ reviewOk: false }, {}, undefined]) {
    const r = decideDelegation(archDispatch('at-qa'), ROSTER, opts)
    assert.equal(r.decision, 'deny', JSON.stringify(opts))
    assert.match(r.reason, /任务评审/)
  }
})

test('评审边照样不许带 isolation、name', () => {
  assert.equal(decideDelegation(archDispatch('at-qa', { isolation: 'worktree' }), ROSTER, { reviewOk: true }).decision, 'deny')
  assert.equal(decideDelegation(archDispatch('at-qa', { name: 'qa' }), ROSTER, { reviewOk: true }).decision, 'deny')
})

test('派发边照旧：架构师派执行角色与 reviewOk 无关；别的角色派 at-qa 照旧按派发边判', () => {
  assert.equal(decideDelegation(archDispatch('at-backend'), ROSTER, { reviewOk: false }).decision, 'allow')
  const product = { ...archDispatch('at-qa'), agent_type: 'poundlock:at-product', agent_id: 'a-prod' }
  assert.equal(decideDelegation(product, ROSTER, { reviewOk: true }).decision, 'deny')
})

test('按派发边算的触达不变：架构师在 S6 不算有活的人（hasWorkIn 为假），触达里没有 at-qa', () => {
  const reach = computeReach({ roster: ROSTER, paths: {} })
  const archReach = reach['at-architect'].reachableRoles
  assert.ok(!archReach.includes('at-qa'))
  assert.equal(hasWorkIn({ stages: STAGES, stageId: 'S6', role: 'at-architect', reachableRoles: archReach }), false)
  assert.equal(hasWorkIn({ stages: STAGES, stageId: 'S5', role: 'at-architect', reachableRoles: archReach }), true)
})

test('at-architect.md 的 Agent(...) 恰好是 can_delegate_to 并上 can_review_with', () => {
  const allow = parseAgentAllowlist(read('agents/at-architect.md')).map(strip).sort()
  const expected = [...ROSTER['at-architect'].can_delegate_to, ...ROSTER['at-architect'].can_review_with].sort()
  assert.deepEqual(allow, expected)
})
