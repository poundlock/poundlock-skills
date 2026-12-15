// 发布纪律的判定核心（M3p，docs/24 §2.3）。纯函数，不读 git、不读文件——CLI 外壳
// scripts/check-version-bump.mjs 负责把两个提交的 version 与改动清单喂进来。
//
// 纪律原文在 CLAUDE.md「部署」：碰了插件会加载的东西，推 main 时要挪 version 的中间一位；
// 只碰散文/docs/tests/scripts 的不用挪，跟下一版一起发（不打 tag、不发 Release），要单独发也可以挪最后一位；
// 不许往回挪。理由：`claude plugin update` 比的是 version 字符串，不是 commit——不挪，用户就拿不到
// 插件会加载的那部分改动；而只碰别的东西时，用户装的插件本来就没有变化，单独发一版没有意义（2026-12-15 定）。
// 某一位长到 10 照常放行：本地实测（docs/108）里版本串只要和已装的不同，`claude plugin update` 就更新，
// 9.9.0 → 9.10.0、→ 10.0.0 都更新了；往回挪由下面的数值比较拦。

// 「插件会加载的东西」的单一真源。以 / 结尾的是目录前缀，其余是仓库根下的文件。
// 出处是 docs/19 §9.3 的纪律正文（「插件真正会加载的任何东西」，含 .claude-plugin/ 下两份
// 清单），外加 stages.produces.md——/poundlock:at-resume 与 at-status 的正文要模型在运行时读它，
// 改它就改了这两条命令的行为。原来那一节在 stages.README.md 里（M3p 复核补进清单）；第 46 条（docs/48）
// 把它拆成给模型读的 stages.produces.md，stages.README.md 从此只给维护者看、不在清单里。
// 正文与门禁指给模型读的插件文件都得在这里：tests/version-bump.test.mjs 从各份 ${CLAUDE_PLUGIN_ROOT}/… 派生着核。
// .claude-plugin/plugin.json 每次发布都会改 version，只改 version 的那一次由
// withoutVersionOnlyManifest 从清单里拿掉，不算在这里。
export const PLUGIN_LOADED = [
  'agents/',
  'commands/',
  'hooks/',
  'skills/',
  'templates/',
  'settings.json',
  'stages.json',
  'stages.tweak.json',
  'roster.json',
  'stages.produces.md',
  '.claude-plugin/plugin.json',
  '.claude-plugin/marketplace.json',
]

const MANIFEST = '.claude-plugin/plugin.json'

// 第 45 条（M4l，docs/47）：每一版改了什么写在 CHANGELOG.md，一版一行「- x.y.z：…」、最新的在最上面。版本号往前挪时，最上面那一行要是这一版。
export const CHANGELOG = 'CHANGELOG.md'
const CHANGELOG_LINE = /^- (\d+\.\d+\.\d+)：(.*\S.*)$/

// 第一个以「- 」开头的行（没有给 null）。
function topChangelogLine(text) {
  if (typeof text !== 'string') return null
  return text.split(/\r?\n/).find((l) => l.startsWith('- ')) ?? null
}

/** CHANGELOG.md 最上面那一版：第一个以「- 」开头的行是「- x.y.z：…」（冒号后面有话）就给它的版本，否则 null。 */
export function latestChangelogVersion(text) {
  const first = topChangelogLine(text)
  const m = first === null ? null : CHANGELOG_LINE.exec(first)
  return m ? m[1] : null
}

/** CHANGELOG.md 里某一版那一行冒号后面的话（版本号整段比）；没有这一行给 null。GitHub Release 的正文用它（M4q，docs/52）。 */
export function changelogEntry(text, version) {
  if (typeof text !== 'string') return null
  for (const line of text.split(/\r?\n/)) {
    const m = CHANGELOG_LINE.exec(line)
    if (m && m[1] === version) return m[2]
  }
  return null
}

function isPluginLoaded(path) {
  return PLUGIN_LOADED.some((p) => (p.endsWith('/') ? path.startsWith(p) : path === p))
}

function parse(v) {
  if (typeof v !== 'string' || !/^\d+\.\d+\.\d+$/.test(v)) return null
  return v.split('.').map(Number)
}

function cmp(a, b) {
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] - b[i]
  return 0
}

/**
 * plugin.json 在两个提交之间只改了 version 时，把它从改动清单里拿掉。任何一侧读不出来就
 * 留着——宁可多要求挪一位，不要漏认。
 * @param {string[]} changed
 * @param {object|null} before 事件之前的 plugin.json（解析后）
 * @param {object|null} after 事件之后的 plugin.json（解析后）
 */
export function withoutVersionOnlyManifest(changed, before, after) {
  if (!changed.includes(MANIFEST)) return changed
  const isObj = (o) => o !== null && typeof o === 'object' && !Array.isArray(o)
  if (!isObj(before) || !isObj(after)) return changed
  // 不排序键：键的顺序变了也算改动——偏严，不漏认。
  const strip = ({ version, ...rest }) => JSON.stringify(rest)
  return strip(before) === strip(after) ? changed.filter((p) => p !== MANIFEST) : changed
}

/**
 * @param {{ before: string|null, after: string, changed: string[], changelog?: string|null }} args
 *   before：事件之前那个提交的 version（那时还没有 plugin.json 则为 null）；
 *   after：事件之后的 version；changed：两个提交之间改动过的路径（仓库相对、正斜杠）；
 *   changelog：事件之后那个提交的 CHANGELOG.md 原文（没有这个文件给 null）——CLI 总是传；不传就不核这一条（只测版本号那几条的判据）。
 * @returns {{ ok: boolean, reason: string }}
 */
export function judgeVersionBump({ before, after, changed, changelog }) {
  const a = parse(after)
  if (!a) {
    return { ok: false, reason: `version ${JSON.stringify(after)} 不是三段纯数字（x.y.z）。` }
  }
  const b = parse(before)
  // 往回挪一律不行，不看改动清单：回滚式 force push 把 main 退回祖先时，三点 diff 的
  // merge-base 就是 head，清单是空的，而用户手里的 version 却比仓库里的新。
  if (b && cmp(a, b) < 0) {
    return { ok: false, reason: `version 往回挪了（${before} → ${after}）。` }
  }
  // 复核（M4l）：版本号往前挪就核 CHANGELOG——排在「没有改动」之前：只挪了版本号的那一次，改动清单被 withoutVersionOnlyManifest 拿空了。
  if (changelog !== undefined && b && cmp(a, b) > 0 && latestChangelogVersion(changelog) !== after) {
    const top = topChangelogLine(changelog)
    return {
      ok: false,
      reason:
        `${CHANGELOG} 最上面那一行${top === null ? '没有「- 」开头的行' : `是「${top}」`}，不是「- ${after}：…」：` +
        `每挪一次版本号，在 ${CHANGELOG} 最上面加一行「- ${after}：这一版改了什么」（全角冒号，冒号后面写这一版改了什么）。`,
    }
  }
  if (!Array.isArray(changed) || changed.length === 0) {
    return { ok: true, reason: '两个提交之间没有改动，不要求挪版本号。' }
  }
  if (before === null || before === undefined) {
    return { ok: true, reason: `事件之前还没有 version，本次记为 ${after}。` }
  }
  if (!b) {
    return { ok: true, reason: `事件之前的 version ${JSON.stringify(before)} 读不成 x.y.z，只校验了 ${after} 的形状。` }
  }
  const loaded = changed.filter(isPluginLoaded)
  if (cmp(a, b) === 0) {
    if (loaded.length === 0) {
      return { ok: true, reason: `没碰插件会加载的东西，不要求挪版本号（仍是 ${after}）：这些改动跟下一版一起发。` }
    }
    return {
      ok: false,
      reason:
        `改了插件会加载的东西，version 却没有往前挪（${before} → ${after}）：claude plugin update 比的是 version 字符串，要挪中间一位。` +
        `这些路径是插件会加载的：${loaded.join('、')}`,
    }
  }
  const middleMoved = a[0] > b[0] || (a[0] === b[0] && a[1] > b[1])
  if (loaded.length > 0 && !middleMoved) {
    return {
      ok: false,
      reason:
        `改了插件会加载的东西，要挪中间一位（${before} → ${after} 只挪了最后一位）。` +
        `这些路径是插件会加载的：${loaded.join('、')}`,
    }
  }
  return { ok: true, reason: `${before} → ${after}` }
}
