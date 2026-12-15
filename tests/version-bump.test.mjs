// 发布纪律的机械判据（M3p，docs/24 §2.3）：碰了插件会加载的东西，推 main 时要挪 version 的中间一位；
// 只碰散文/文档/测试的不用挪、跟下一版一起发，要单独发也可以挪最后一位（2026-12-15 定）；不许往回挪；某一位长到 10 照常放行。
//
// docs/19 §9.2 当年裁定「只立纪律、不配判据」，理由是发布在这个仓库里没有机械表征：
// 放在 node --test 里的判据会在每一个开发中 commit 上红，红了等于没红。它同时写下了改判
// 条件——「出现 .github/workflows/，也就是有东西在 push 到 main 这个时刻真的跑一次」。
// 这一轮加了 CI，所以这条判据只在 CI 的「推 main / 向 main 提 PR」两个事件上跑
// （scripts/check-version-bump.mjs），比的是事件前后两个提交，不是树里的字。
// 前半测纯函数：给定前后版本号与改动文件清单，判得对不对；末尾在临时 git 仓库里测 CLI 外壳。
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
const NL = String.fromCharCode(10)
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CHANGELOG, judgeVersionBump, latestChangelogVersion, PLUGIN_LOADED, withoutVersionOnlyManifest } from '../scripts/lib/version-bump.mjs'

const ok = (args) => judgeVersionBump(args).ok

test('只改文档、挪了最后一位 → 通过', () => {
  assert.equal(ok({ before: '0.7.7', after: '0.7.8', changed: ['docs/x.md', 'README.md'] }), true)
})

test('只改文档、测试、脚本，版本号没动 → 通过：跟下一版一起发，不单独发一版', () => {
  const r = judgeVersionBump({ before: '0.7.7', after: '0.7.7', changed: ['README.md', 'docs/x.md', 'tests/a.test.mjs', 'scripts/b.mjs'], changelog: '- 0.7.7：上一版' + NL })
  assert.equal(r.ok, true)
  assert.match(r.reason, /跟下一版一起发/)
})

test('碰了插件会加载的东西、版本号没动 → 不通过，理由点名那些路径', () => {
  const r = judgeVersionBump({ before: '0.7.7', after: '0.7.7', changed: ['README.md', 'agents/at-pm.md'] })
  assert.equal(r.ok, false)
  assert.match(r.reason, /agents\/at-pm\.md/)
  assert.match(r.reason, /中间一位/)
})

test('碰了 hooks/、只挪了最后一位 → 不通过，理由点名要挪中间一位', () => {
  const r = judgeVersionBump({ before: '0.7.7', after: '0.7.8', changed: ['hooks/gate.mjs'] })
  assert.equal(r.ok, false)
  assert.match(r.reason, /中间一位/)
  assert.match(r.reason, /hooks\/gate\.mjs/)
})

test('碰了 hooks/、挪了中间一位 → 通过', () => {
  assert.equal(ok({ before: '0.7.7', after: '0.8.0', changed: ['hooks/gate.mjs'] }), true)
})

test('挪了第一位也算挪过中间一位 → 通过', () => {
  assert.equal(ok({ before: '0.9.3', after: '1.0.0', changed: ['agents/at-pm.md'] }), true)
})

test('插件会加载的每一类路径都被认出来——漏认一类，那类改动就能只挪最后一位混过去', () => {
  for (const path of [
    'agents/at-pm.md',
    'commands/at.md',
    'hooks/hooks.json',
    'skills/at-api-contract/SKILL.md',
    'templates/project.json',
    'settings.json',
    'stages.json',
    'stages.tweak.json',
    'roster.json',
    'stages.produces.md',
    '.claude-plugin/marketplace.json',
    '.claude-plugin/plugin.json',
  ]) {
    assert.equal(ok({ before: '0.7.7', after: '0.7.8', changed: [path] }), false, path)
  }
})

test('PLUGIN_LOADED 与上一条逐一列举的清单一致——多认或少认都要有人来改这里', () => {
  assert.deepEqual(
    [...PLUGIN_LOADED].sort(),
    [
      '.claude-plugin/marketplace.json',
      '.claude-plugin/plugin.json',
      'agents/',
      'commands/',
      'hooks/',
      'roster.json',
      'settings.json',
      'skills/',
      'stages.json',
      'stages.produces.md',
      'stages.tweak.json',
      'templates/',
    ],
  )
})

// 第 46 条（docs/48）：角色正文、命令、skill、模板、stages.produces.md 与门禁指给模型读的插件文件（`${CLAUDE_PLUGIN_ROOT}/…`），
// 改它就改了运行时的行为——都得算插件会加载的。原来 stages.README.md 是事后才补进清单的（M3p 复核）；这一条让清单跟着正文的指向走。
// 漏了花括号的 $CLAUDE_PLUGIN_ROOT/… 也认（复核，docs/48 §8）。门禁代码里用 join(ROOT, …) 拼出来叫模型读的路径认不出（docs/48 §4）。
const REPO = join(dirname(fileURLToPath(import.meta.url)), '..')
function filesUnder(dir) {
  const out = []
  for (const name of readdirSync(join(REPO, dir))) {
    const rel = `${dir}/${name}`
    if (statSync(join(REPO, rel)).isDirectory()) out.push(...filesUnder(rel))
    else out.push(rel)
  }
  return out
}
test('第 46 条：正文与门禁指给模型读的每一个插件文件都算插件会加载的——改了它只挪最后一位不通过', () => {
  const sources = [...['agents', 'commands', 'skills', 'templates', 'hooks'].flatMap(filesUnder), 'stages.produces.md']
  const pointed = new Set()
  for (const f of sources) {
    for (const m of readFileSync(join(REPO, f), 'utf8').matchAll(/\$\{?CLAUDE_PLUGIN_ROOT\}?\/([A-Za-z0-9_.\/-]*[A-Za-z0-9_])/g)) pointed.add(m[1])
  }
  for (const p of ['stages.produces.md', 'stages.json', 'commands/at.md', 'hooks/boot.mjs']) assert.ok(pointed.has(p), `前置：没抽到 ${p}——抽到的：${[...pointed].join('、')}`)
  for (const p of pointed) assert.equal(ok({ before: '0.7.7', after: '0.7.8', changed: [p] }), false, `${p} 被指给模型读，却不算插件会加载的`)
})

test('前缀不粘连：hooks-old.md 不是 hooks/ 下的文件', () => {
  assert.equal(ok({ before: '0.7.7', after: '0.7.8', changed: ['hooks-old.md'] }), true)
})

test('只认仓库根下的那几个目录与文件——docs/hooks/、tests/fixtures/agents/、docs/settings.json 都是散文；stages.README.md 是给维护者的（第 46 条）', () => {
  for (const path of ['docs/hooks/x.md', 'tests/fixtures/agents/a.md', 'docs/settings.json', 'docs/stages.README.md', 'stages.README.md']) {
    assert.equal(ok({ before: '0.7.7', after: '0.7.8', changed: [path] }), true, path)
  }
})

test('某一位长到 10 照常放行：按数比，不按字符串比', () => {
  assert.equal(ok({ before: '0.7.9', after: '0.7.10', changed: ['README.md'] }), true)
  assert.equal(ok({ before: '9.9.3', after: '9.10.0', changed: ['hooks/gate.mjs'] }), true)
  assert.equal(ok({ before: '9.9.0', after: '10.0.0', changed: ['hooks/gate.mjs'] }), true)
})

test('按数比才认得出往回挪：9.10.0 → 9.9.9 不通过（按字符串比它是往前）', () => {
  assert.equal(ok({ before: '9.10.0', after: '9.9.9', changed: ['README.md'] }), false)
})

test('版本号不是三段纯数字（例如 -wip 后缀）→ 不通过', () => {
  assert.equal(ok({ before: '0.7.7', after: '0.7.8-wip', changed: ['README.md'] }), false)
})

test('版本号往回挪 → 不通过', () => {
  assert.equal(ok({ before: '0.8.0', after: '0.7.9', changed: ['README.md'] }), false)
})

test('版本号往回挪、而改动清单是空的（回滚式 force push：head 是 base 的祖先）→ 不通过', () => {
  assert.equal(ok({ before: '0.8.0', after: '0.7.7', changed: [] }), false)
})

test('事件之前的 version 读不成 x.y.z 时只校验之后的形状', () => {
  assert.equal(ok({ before: 'garbage', after: '0.7.8', changed: ['hooks/gate.mjs'] }), true)
})

test('没有任何改动 → 通过，不要求挪版本号', () => {
  assert.equal(ok({ before: '0.7.7', after: '0.7.7', changed: [] }), true)
})

test('事件之前还没有 plugin.json（before 为 null）→ 只校验 after 的形状', () => {
  assert.equal(ok({ before: null, after: '0.1.0', changed: ['.claude-plugin/plugin.json'] }), true)
  assert.equal(ok({ before: null, after: 'x', changed: ['.claude-plugin/plugin.json'] }), false)
})

// ---- plugin.json：只改了 version 不算「改了插件会加载的东西」----
//
// 每次发布都改 plugin.json 的 version；要是它一出现就算插件会加载的改动，纯文档发布也得挪中间
// 一位。所以只有 version 以外的字段变了，它才留在清单里。

test('plugin.json 只改了 version：从清单里拿掉', () => {
  const changed = ['README.md', '.claude-plugin/plugin.json']
  assert.deepEqual(
    withoutVersionOnlyManifest(changed, { name: 'a', version: '0.7.7' }, { name: 'a', version: '0.7.8' }),
    ['README.md'],
  )
})

test('plugin.json 还改了别的字段：留在清单里', () => {
  const changed = ['.claude-plugin/plugin.json']
  assert.deepEqual(
    withoutVersionOnlyManifest(changed, { name: 'a', version: '0.7.7' }, { name: 'b', version: '0.7.8' }),
    changed,
  )
})

test('plugin.json 一侧读不出来：留在清单里，宁可多要求一位', () => {
  const changed = ['.claude-plugin/plugin.json']
  assert.deepEqual(withoutVersionOnlyManifest(changed, null, { version: '0.7.8' }), changed)
})

// ---- CLI 外壳：在临时 git 仓库里造真的提交 ----
//
// 纯函数测不到「从 git 取改动清单」这一层（M3p 复核：改名移出插件目录只列新路径、中文路径被
// 加引号转义、force push 之后拿不到 before 被静默放行，三处都在这一层）。

const CLI = join(dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'check-version-bump.mjs')

function withRepo(body) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'poundlock-vb-')))
  const git = (...args) =>
    execFileSync('git', ['-c', 'commit.gpgsign=false', '-c', 'core.autocrlf=false', ...args], {
      cwd: dir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim()
  const write = (rel, text) => {
    mkdirSync(dirname(join(dir, rel)), { recursive: true })
    writeFileSync(join(dir, rel), text)
  }
  const manifest = (version, extra = {}) =>
    write('.claude-plugin/plugin.json', JSON.stringify({ name: 'x', version, ...extra }))
  const commit = (msg) => {
    git('add', '-A')
    git('commit', '-q', '-m', msg)
    return git('rev-parse', 'HEAD')
  }
  const check = (base, head) =>
    spawnSync(process.execPath, [CLI, base, head], { cwd: dir, encoding: 'utf8' })
  try {
    git('init', '-q')
    git('config', 'user.email', 't@example.com')
    git('config', 'user.name', 't')
    body({ git, write, manifest, commit, check })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('CLI：把插件目录里的文件改名挪出去、只挪最后一位 → 不通过（改名要当删除算）', () => {
  withRepo(({ write, manifest, commit, git, check }) => {
    write('hooks/a.mjs', 'export {}\n')
    write('docs/README.md', '# docs\n') // git mv 要求目标目录已经存在
    manifest('0.7.7')
    const base = commit('base')
    git('mv', 'hooks/a.mjs', 'docs/a.mjs')
    manifest('0.7.8')
    const head = commit('move')
    assert.equal(check(base, head).status, 1)
  })
})

test('CLI：插件目录下的中文路径被认出来——不被 git 的引号转义藏掉', () => {
  withRepo(({ write, manifest, commit, check }) => {
    manifest('0.7.7')
    const base = commit('base')
    write('skills/中文技能/SKILL.md', '# x\n')
    manifest('0.7.8')
    const head = commit('add')
    assert.equal(check(base, head).status, 1)
  })
})

test('CLI：只改文档、只挪最后一位 → 通过（锚：上面两条红不是因为 CLI 一律判红）', () => {
  withRepo(({ write, manifest, commit, check }) => {
    manifest('0.7.7')
    const base = commit('base')
    write('docs/说明.md', '# x\n')
    manifest('0.7.8')
    write('CHANGELOG.md', '# 更新记录\n\n- 0.7.8：文档。\n- 0.7.7：起点。\n')
    const head = commit('docs')
    const r = check(base, head)
    assert.equal(r.status, 0, r.stdout + r.stderr)
  })
})

test('CLI：plugin.json 改了 version 以外的字段、只挪最后一位 → 不通过', () => {
  withRepo(({ manifest, commit, check }) => {
    manifest('0.7.7')
    const base = commit('base')
    manifest('0.7.8', { description: 'changed' })
    const head = commit('desc')
    assert.equal(check(base, head).status, 1)
  })
})

test('CLI：回滚式 force push（head 是 base 的祖先、版本号往回挪）→ 不通过', () => {
  withRepo(({ write, manifest, commit, check }) => {
    manifest('0.7.7')
    const old = commit('old')
    write('hooks/a.mjs', 'export {}\n')
    manifest('0.8.0')
    const newer = commit('new')
    assert.equal(check(newer, old).status, 1)
  })
})

test('CLI：事件之前的提交拿不到（force push 之后）→ 不通过，不静默放行', () => {
  withRepo(({ manifest, commit, check }) => {
    manifest('0.7.7')
    const head = commit('only')
    const r = check('1234567890abcdef1234567890abcdef12345678', head)
    assert.equal(r.status, 1, r.stdout + r.stderr)
  })
})

test('CLI：推一条新分支（before 全零）→ 跳过，通过', () => {
  withRepo(({ manifest, commit, check }) => {
    manifest('0.7.7')
    const head = commit('only')
    assert.equal(check('0000000000000000000000000000000000000000', head).status, 0)
  })
})

// ---- 第 45 条（M4l）：每挪一次版本号，CHANGELOG.md 最上面那一版就是这一版 ----

test('M4l latestChangelogVersion：第一条「- x.y.z：…」的版本；没有、读不出、不是这个形状给 null', () => {
  assert.equal(CHANGELOG, 'CHANGELOG.md')
  assert.equal(latestChangelogVersion('# 更新记录\n\n说明。\n\n- 2.9.1：工程卫生。\n- 2.9.0：收口读验收结论。\n'), '2.9.1')
  assert.equal(latestChangelogVersion('- 2.9.1：x\r\n- 2.9.0：y\r\n'), '2.9.1')
  assert.equal(latestChangelogVersion('# 更新记录\n'), null)
  assert.equal(latestChangelogVersion('- 2.9.1 工程卫生\n'), null, '版本后面要紧跟全角冒号')
  assert.equal(latestChangelogVersion('- 2.9.1：\n'), null, '冒号后面要有话')
  assert.equal(latestChangelogVersion(null), null)
  assert.equal(latestChangelogVersion('- 草稿：先写着\n- 2.9.1：x\n'), null, '最上面那一行写坏了：不往下找')
})

test('M4l judgeVersionBump：版本号往前挪、传了 changelog——最上面那一版不是这一版（没有、没写这一版、写在下面）不通过；是就通过；没往前挪不核', () => {
  const ok = { before: '0.7.7', after: '0.7.8', changed: ['docs/a.md'] }
  assert.equal(judgeVersionBump({ ...ok, changelog: '- 0.7.8：文档。\n- 0.7.7：起点。\n' }).ok, true)
  for (const changelog of [null, '# 更新记录\n', '- 0.7.7：起点。\n', '- 0.7.7：起点。\n- 0.7.8：文档。\n']) {
    const r = judgeVersionBump({ ...ok, changelog })
    assert.equal(r.ok, false, JSON.stringify(changelog))
    assert.match(r.reason, /CHANGELOG\.md/)
    assert.match(r.reason, /0\.7\.8/)
  }
  assert.equal(judgeVersionBump(ok).ok, true, '没传 changelog（只测版本号那几条）照旧')
  assert.equal(judgeVersionBump({ before: '0.7.7', after: '0.7.7', changed: [], changelog: null }).ok, true, '没有改动：不要求挪，也不核')
})

test('M4l CLI：版本号往前挪而 CHANGELOG.md 最上面不是这一版 → 不通过；补上那一行 → 通过', () => {
  withRepo(({ write, manifest, commit, check }) => {
    manifest('0.7.7')
    write('CHANGELOG.md', '- 0.7.7：起点。\n')
    const base = commit('base')
    write('docs/说明.md', '# x\n')
    manifest('0.7.8')
    const bad = commit('no changelog line')
    const r = check(base, bad)
    assert.equal(r.status, 1, r.stdout + r.stderr)
    assert.match(r.stdout, /CHANGELOG\.md/)
    write('CHANGELOG.md', '- 0.7.8：文档。\n- 0.7.7：起点。\n')
    const good = commit('changelog')
    assert.equal(check(base, good).status, 0)
  })
})

test('M4l 复核：只挪了版本号（改动清单被拿空）也核 CHANGELOG；拒绝理由引出最上面那一行', () => {
  const r = judgeVersionBump({ before: '0.7.7', after: '0.7.8', changed: [], changelog: '- 0.7.7：起点。' + NL })
  assert.equal(r.ok, false)
  assert.ok(r.reason.includes('「- 0.7.7：起点。」'), r.reason)
  const bad = judgeVersionBump({ before: '0.7.7', after: '0.7.8', changed: ['docs/a.md'], changelog: '- 0.7.8: 半角冒号' + NL })
  assert.ok(!bad.ok && bad.reason.includes('「- 0.7.8: 半角冒号」'), bad.reason)
  const none = judgeVersionBump({ before: '0.7.7', after: '0.7.8', changed: ['docs/a.md'], changelog: '# 更新记录' + NL })
  assert.ok(!none.ok && none.reason.includes('没有「- 」开头的行'), none.reason)
})
