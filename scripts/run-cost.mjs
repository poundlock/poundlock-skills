#!/usr/bin/env node
// 一趟真实 run 花了多少（用法见 docs/00-现行参考.md「量一趟 run 的开销」）。只读。
//
//   node scripts/run-cost.mjs <主会话转录 .jsonl> [--run <项目>/.poundlock/runs/<id>] [--json]
//
// 主会话转录在 ~/.claude/projects/<项目目录名>/<会话 id>.jsonl；它的子代理在同名目录下的 subagents/agent-<id>.jsonl（旁边的 .meta.json 记着角色）。
// --run 给了就再读那一趟的 state.json 与 dispatches.jsonl：回退、返工窗口、每个子代理被 H5b 拦回几次。阶段链读本仓库的 stages.json。
// 输出 Markdown（--json 输出机器读的一份）。转录里的正文一个字都不打印。
import { readFileSync, readdirSync, existsSync } from 'fs'
import { join, basename } from 'path'
import { fileURLToPath } from 'url'
import { summarizeTranscript, readMeta, summarizeRun, renderReport } from './lib/run-cost.mjs'

const args = process.argv.slice(2)
const json = args.includes('--json')
const runAt = args.indexOf('--run')
const runDir = runAt >= 0 ? args[runAt + 1] : null
const main = args.find((a, i) => !a.startsWith('--') && (runAt < 0 || i !== runAt + 1))
if (!main || !existsSync(main)) {
  process.stderr.write('用法：node scripts/run-cost.mjs <主会话转录 .jsonl> [--run <项目>/.poundlock/runs/<id>] [--json]\n')
  process.exit(2)
}

const read = (p) => {
  try {
    return readFileSync(p, 'utf8')
  } catch {
    return null
  }
}

const agents = [{ name: '主会话', role: null, agentId: null, stats: summarizeTranscript(read(main)) }]
const subDir = join(main.replace(/\.jsonl$/, ''), 'subagents')
if (existsSync(subDir)) {
  for (const f of readdirSync(subDir).filter((n) => /^agent-.+\.jsonl$/.test(n)).sort()) {
    const agentId = basename(f, '.jsonl').slice('agent-'.length)
    const meta = readMeta(read(join(subDir, `agent-${agentId}.meta.json`)) ?? '')
    agents.push({ name: agentId, role: meta.role, agentId, stats: summarizeTranscript(read(join(subDir, f))) })
  }
}

let run = null
if (runDir) {
  const stages = JSON.parse(readFileSync(fileURLToPath(new URL('../stages.json', import.meta.url)), 'utf8'))
  run = summarizeRun({ stateText: read(join(runDir, 'state.json')), dispatchesText: read(join(runDir, 'dispatches.jsonl')), stageOrder: Object.keys(stages) })
}

process.stdout.write(json ? `${JSON.stringify({ agents, run }, null, 2)}\n` : renderReport({ agents, run }))
