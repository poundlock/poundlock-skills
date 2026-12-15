<div align="center">

<img src="https://avatars.githubusercontent.com/u/358854936?s=200&v=4" width="96" height="96" alt="poundlock">

# poundlock

**A ten-role software development team — as a Claude Code plugin**

Type one command and your session becomes the project manager: it dispatches work through a layered hierarchy, gates enforce the order, and business acceptance runs as its own track.

[![version](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fpoundlock%2Fpoundlock-skills%2Fmain%2F.claude-plugin%2Fplugin.json&query=%24.version&label=version&color=blue)](.claude-plugin/plugin.json) [![license](https://img.shields.io/github/license/poundlock/poundlock-skills)](./LICENSE) ![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-D97757)

**English** · [简体中文](#chinese)

</div>

**Status:** ten roles on an `S1`–`S8` stage chain, run end to end on a real project (loaded with `--plugin-dir`); loading, commands and all six gates are also verified for the GitHub install.

## Features

- 🧭 **A session becomes the project manager on demand.** A new session is plain Claude Code; type a team command and that session becomes the project manager, the only role you talk to from then on. It freezes your requirement word for word as the contract, then dispatches product, architecture, implementation, testing and acceptance roles layer by layer.
- 🚦 **Gates enforce the order.** Six hook gates — dispatch whitelist, readiness, write-path isolation, contract protection, deliverable checks and rework budget — stop out-of-order dispatch, out-of-bounds writes, and skipped or unfinished stages.
- ✅ **Business acceptance is its own track.** Beyond testing, a separate acceptance pass checks the result against your original words, clause by clause.
- 👀 **You can watch every role.** In the desktop app each role's full run can be viewed on its own, and roles in the same stage work in parallel.
- 📦 **No npm dependencies.** A pure plugin that only needs Node on the PATH: no services, no open ports.

## Installation

Run these in the **project directory** you want the team to work in:

```sh
claude plugin marketplace add poundlock/poundlock-skills --scope local
claude plugin install poundlock@poundlock --scope local
```

After that, a new session in that directory is plain Claude Code: every tool is there, and the gates stay out of its ordinary work. To use the team, type one of the commands under [Usage](#usage) in a session, and that session becomes the project manager. The plugin applies to this one project only.

> [!WARNING]
> **Install with `--scope local`.** If `install` runs without it, or you pick the default first option in the `/plugin` panel, you get a user-scope install: every session on this machine, in every project, then carries the gates' hooks and an extra reminder line each turn, and the team commands work in any project. If that happened, run `claude plugin uninstall poundlock@poundlock` (no `--scope` — that removes the user-scope copy) and reinstall as above. `marketplace add` without it only registers the marketplace at user level and installs nothing.

**Language:** the plugin runs in Chinese — role prompts, artifact templates, gate messages and status lines are all Chinese, and the gates recognise a few Chinese labels verbatim (for example the rework-approval label under “When it asks you”).

**Requirements:**

- **Node 16.9 or later** on the PATH that Claude Code starts with — the gates run on it. A native install of Claude Code does not need Node itself, so check it separately. Sessions started from the desktop app or an IDE use that app's environment, which may differ from your terminal's; after installing or switching Node, restart Claude Code (quit the desktop app completely and reopen it).
- **Claude Code 2.1.325 or later.** For the desktop app, keeping the app up to date is enough.
- **On native Windows, Git for Windows.** The roles run commands only through `Bash` (Git Bash); without it Claude Code offers only PowerShell, so the roles cannot install, build or test, and the project manager stops and tells you.

If Node is missing or too old for the gates to start, or hooks are disabled, the platform blocks nothing: no gate takes effect, and at most one easy-to-miss grey line appears. That is why the project manager runs a **gate self-check** at the start of `/poundlock:at`, `/poundlock:at-tweak`, `/poundlock:at-resume`, `/poundlock:at-init` and `/poundlock:at-skills`, and again after each message you send, before its first dispatch or first write under `.poundlock` in that turn (including after a session is resumed): it deliberately writes a file the gates always block. Each self-check shows up as a blocked write (shown as an error) whose text starts with the self-check's “online” message — that is expected. If the gates fail to block it, the project manager stops and tells you what to check. `/poundlock:at-status` is read-only and skips this check.

If Node starts but is too old, the gates refuse every dispatch and write and say which version to install. The self-check does not check the Claude Code version: on an older Claude Code a team command may fail to make the session the project manager (the self-check then says the session is not a project manager session), or the self-check may pass while layered dispatch still fails — so check it yourself with `claude --version` in a terminal, and keep the desktop app up to date.

**Update** — a new release arrives only when its version number changes, and sessions already open need a restart. If you are upgrading from an earlier version: after the upgrade, new sessions are no longer the project manager by default; type a command under [Usage](#usage) to use the team. What changed in each version is in [CHANGELOG.md](CHANGELOG.md), and every version has a matching tag (`v` plus the version number). Updating between runs is best; a run in progress can carry on after an update, and if the gates ever block it with no way forward, start a new run (`/poundlock:at`).

```sh
claude plugin update poundlock@poundlock --scope local
```

**Uninstall**:

```sh
claude plugin uninstall poundlock@poundlock --scope local
```

Uninstalling neither removes the marketplace nor deletes the plugin copy under `~/.claude/plugins/cache/`. For a full cleanup, also run `claude plugin marketplace remove poundlock --scope local` and delete that cache by hand.

<details>
<summary>Load from a local clone without installing (for development)</summary>

```sh
claude --plugin-dir /path/to/poundlock
```

Loaded this way, pass the flag again every time you resume a session — see [Known Limitations](#known-limitations).

</details>

## Usage

### Commands

Type any command in the table below (except `/poundlock:at-status`) in a session, and that session becomes a **project manager session** — the gates record it by session and the project manager takes it over — until the session ends or you run `/clear`. For an ordinary session, open a new one. Start a run in a fresh session if you can: whatever is already in the conversation when you type the command comes along into the project manager session.

| Command | What it does |
|---|---|
| `/poundlock:at-init` | **First, once per project.** Writes `.poundlock/project.json` |
| `/poundlock:at <requirement>` | **Start a run.** Your words become the contract; it runs `S1` to `S8` |
| `/poundlock:at-tweak <change>` | **Small changes after delivery.** The project manager dispatches developers directly and shows you each round; tests and delivery only after you pick 「可以了，收尾」 |
| `/poundlock:at-status` | **Check progress.** Stage, deliverables, rework, open questions |
| `/poundlock:at-resume` | **Resume a run.** After compaction or in a new session |
| `/poundlock:at-skills` | **Give roles your skills.** Register skills installed on this machine to roles (copied into the project); asks before syncing a newer version |

You can start before the request is worked out. When `/poundlock:at` comes without a request, or the request leaves things open, the project manager first asks you a few questions (one at a time) and writes up the request for you to review; pick 「照这份需求开始」 (start with this request) and the run starts from it, with that write-up recorded in the contract. A request that is already clear starts right away.

If you worked the request out elsewhere (say, a design doc brainstormed with superpowers in a session without poundlock), paste only what to build, who it is for, what done looks like and what is out of scope, not the whole document: every sentence after `/poundlock:at` is taken as your own words.

Small changes go through `/poundlock:at-tweak`: several sessions can each run a tweak at the same time; the gates record the files the developers in each tweak change, and another tweak that tries to edit one of them is refused (the later one waits for the earlier one to wrap up; files changed through Bash are not recorded). While a tweak is open you cannot start a full run, and while a full run is open you cannot start a tweak. You can abandon a run you no longer want: the project manager lists the changed files, asks whether to revert them, and once you pick 「放弃这一趟」 (abandon this run) it is frozen and stops blocking others.

### How a run flows

<!-- stages.json is the source of truth for stages and roles; tests/readme-sync.test.mjs pins this diagram's arrow count to the number of stages -->
```mermaid
flowchart TB
    R([Your requirement]) --> plan
    subgraph plan [Planning]
        direction LR
        C[Contract<br/>project manager] --> P[Product design<br/>product · UI] --> A[Technical plan<br/>architect] --> D[Dispatch decision<br/>project manager]
    end
    plan --> build
    subgraph build [Execution]
        direction LR
        I[Implementation<br/>backend · frontend · UI<br/>iOS · Android] --> Q[Testing] --> V[Business acceptance] --> S([Delivery<br/>project manager])
    end
```

Implementation roles are dispatched by the architect — the project manager does not skip levels — and roles in the same stage work in parallel. Who may dispatch whom is defined in `roster.json`; which role does each stage and what it hands over, in `stages.json`.

In the technical plan, the architect splits implementation into a task plan: each task names its implementation role, what it depends on, the files it changes and the tests that prove it done, and every acceptance criterion and ruling of yours must map to some test. During implementation each implementation role is a lane: lanes run in parallel, and tasks within a lane run one at a time; the architect checks each task as soon as it is done, and tasks that others depend on or that carry risk also get a separate review from the testing role. When tests fail, the testing role traces the root cause and names which task (or which interface between tasks, the plan, or the requirement) is at fault, and the project manager sends only those tasks back for rework.

Implementation roles write automated tests for every new behavior; the testing role runs them but never writes them, and missing tests fail the testing stage and send the run back to implementation. Tests are skipped only when a run adds no new behavior or when you said so — in your original request or in an answer you gave later. Tests that were already failing before the run still count as failures unless you said, the same way, that they do not; otherwise the project manager asks whether to deliver as is.

Once delivered, the run is closed: no more rollbacks and no more dispatches. For further changes or fixes, start a new run with `/poundlock:at <change>` (a new contract and a fresh rework budget). During rework, the test, acceptance and delivery reports are always produced anew rather than carried over from the previous round.

### When it asks you

The project manager is the only role that talks to you, and it stops to ask only about the kinds of things below:

| Kind | When |
|---|---|
| Sensitive | Secrets, spending, publishing, deleting others' files or data, `git push`, CI/CD or prod config, git commands that rewrite the working tree or history, killing processes it didn't start |
| Conflict | A role says your request cannot be met as written, or the work would go beyond what you asked, or two of the contract's clauses cannot both be met |
| Trade-off | Two options both meet the contract, can't both be had, and differ in ways you'd notice |
| Gap | The requirement contradicts itself or lacks key facts; any guess may waste the work |
| Rework | Rework still fails after its budget is used up |
| Blocked | A missing tool, service or permission stops the build or tests, so the work can't be delivered or verified |

Each question quotes the contract and offers two to four concrete options with their consequences and a recommendation; your answer is added to the contract as a revision. Technology choices, which roles to leave out and code style are decided without asking you — except dropping testing altogether (which drops acceptance with it): unless the run only touches documentation or you said this run needs no testing, it asks you first.

Also, if you start a new run while the previous one is unfinished, it first asks which one to continue; in a git repository, setup also asks once whether to add `.poundlock/` to `.gitignore`.
A run belongs to the session that started it: running `/poundlock:at` in another session does not start a second run — it asks whether you meant to add to that run, and if so sends you back to the original session to say it there; if the original session is closed, take the run over in the new session with `/poundlock:at-resume`. When closing a run, it lists the services the team recorded that are still running and asks whether to stop them; other processes whose command line mentions the project folder are only listed, never touched.

When tests or acceptance did not pass, only the option 「照现状交付」 is recorded by the gates as approval to deliver as is, and a message containing just that line counts too; the approval only covers the test report or acceptance conclusion as it was at that moment.

When rework runs out, only the option 「再返工一轮：回到 <stage>」 is recorded by the gates as approval for another round; a message containing just that line counts too — in a session that cannot ask you (a background session, `-p` without a permission prompt), it is the only way.

### Where things land

```text
.poundlock/
├── project.json         the survey: writable directories per role, available roles, build and test commands
├── reach.json           where each role can actually write once dispatch is taken into account
├── current-run          the id of the current run
├── pm-sessions.json     which sessions are project manager sessions: where you ran a team command (recorded by the gates)
├── user-words.json      the words you last wrote after /poundlock:at, or the request write-up you approved (recorded by the gates)
└── runs/<run_id>/
    ├── 00-contract.md   the contract: your words and its revisions
    ├── …                each stage's deliverables (one per implementation role in the implementation stage)
    ├── 05-review/       task review conclusions from the implementation stage (one per reviewed task)
    ├── approvals.jsonl  extra rework rounds and deliveries as is you approved (recorded by the gates)
    ├── contract-base.json the gates' contract baseline: your words, and the verification conclusions at each requirement change
    ├── delivered.json   the gates' snapshot of delivered artifacts
    ├── dispatches.jsonl the gates' record of dispatches: who was sent out in which stage, and how many times a stop was blocked
    ├── state.json       the run's ledger
    ├── user-words.json  this run's request in your words (recorded by the gates; the contract's first section is checked against it)
    └── writes.jsonl     the project files sub-agents wrote (recorded by the gates; checked against the task plan when the implementation stage ends)
```

The code itself goes into the directories `project.json` assigns to each role.

We suggest adding `.poundlock/` to `.gitignore` (the project manager asks you first during setup): left untracked and unignored, `git clean -fd` or `git stash -u` sweeps away or stashes the run in progress and the gates lose it; committed, `git stash` or `git checkout -- .` rolls `state.json` back to the committed version, rework counts included.

## Watching each role

In the desktop app the project manager is the session where you typed the team command; every other role is a subagent it dispatches. Each dispatch collapses into one grey line in the conversation (such as "Ran an agent, finished 6 background tasks"):

1. **Click that line** to open the Background tasks panel: one entry per role (including roles the architect dispatches in turn), with status, time, usage and tool-call count.
2. **Click View transcript** on an entry to see that role's full run: the task it was given, the files it read, what it changed, the commands it ran, and the report it handed back.

You can watch a role but not talk to it: roles report their questions to the project manager, which asks you, and a whole run stays one session. The project manager runs on the session's model (in the desktop app, the one you pick) and the other roles on `sonnet`.

In the CLI, if you want a project manager whose tool surface the platform locks down, start the session with `claude --agent poundlock:at-pm`: such a session is the project manager from the start, defaults to `sonnet` (see `agents/at-pm.md`), which `--model` overrides, and has the tool surface described under [Known Limitations](#known-limitations).

## Known Limitations

> [!WARNING]
> **This is not a sandbox.** Write-path isolation governs every team role except the project manager by the `paths` in `project.json`: outside the run directory a role may write only its own prefixes, and nothing at all without an entry — including `at-qa` and `at-acceptance`, which claim no directories by design and write only their own deliverable in the run directory. A claimed directory does not carry the `CLAUDE.md`, `CLAUDE.local.md`, `.claude/` or `.git` below it — those have to be claimed by name (after asking you) — and no role may create an `.poundlock/` inside it. `Bash` is not watched by any gate, and implementation roles keep it to build and test. Before implementation (and during it, when a role is refused) the project manager adds prefixes to `paths` from the architecture plan (it only adds; it asks you first for `.claude/`, CI/CD or credential locations; it tells you what it added); they stay for later runs.

> [!WARNING]
> **A project manager session keeps your usual tools; the gates block only a few.** A session where you typed a team command can still use MCP tools and web search and fetch; the gates block five tools — Skill, SendMessage, ListAgents, EnterWorktree and Workflow — because they could start or resume subagents around the dispatch gate, or switch worktrees. It can change anything an ordinary session can, and what keeps the project manager inside the target project is its role definition, not its permissions. Skills that come with other plugins are therefore out of its reach, though slash commands you type yourself are unaffected. In the CLI, a session started with `--agent poundlock:at-pm` has its tool surface locked by the platform to `Agent(...)` (bound by the dispatch whitelist), `AskUserQuestion`, `Bash`, `Read`, `Glob`, `Grep`, `Write` and `Edit`: it does not get the MCP tools or the web search and fetch tools (WebSearch, WebFetch), and has no Skill tool. To let roles use skills you installed yourself, register them with `/poundlock:at-skills`: each is copied into the project and roles read it from there; a skill is instructions someone else wrote, so the roles you register it to will follow it, and you are shown what changed before a newer version is synced. On the team only `at-ui` gets an extra set of browser tools for looking at pages: if you have installed the Playwright plugin from the official plugin marketplace, it opens the pages it serves on your machine and takes screenshots to check how they look (a browser window pops up, and the screenshots stay under .playwright-mcp/ in the project root); without that plugin it says plainly that it has not looked. No other role gets MCP or web tools: each role gets only the tools on its own list. Installed as above, its reach is limited to the one project directory that declares it.

> [!NOTE]
> **In an ordinary session the gates stay out of normal work, but team work is off limits.** A session where you have not typed a team command dispatches subagents such as `Explore` and writes project files as usual; it just cannot write under `.poundlock/` with Edit or Write, or dispatch team roles, and the refusal says which command to type. The plugin adds an English reminder line starting with `poundlock reminder:` after each of your messages; it only speaks to project manager sessions, and an ordinary session can ignore it.

> [!NOTE]
> **An `agent` key in your settings keeps a session from becoming the project manager.** If user, project or local settings set an `agent` key (or the session was started with another `--agent`), the session takes that agent's identity, a team command does not make it a project manager session, and the team cannot run (the gates say so): remove that setting, or start the session with `--agent poundlock:at-pm` instead.

> [!NOTE]
> **If the project's `CLAUDE.md` imports large documents, the main session, where the project manager runs, still reads them in full** (the other roles do not get it automatically and read only the one at the project root when they start): exclude those files with `claudeMdExcludes` in the project's `.claude/settings.local.json` (it applies to you only).

> [!IMPORTANT]
> **When loading with `--plugin-dir`, pass it every time you resume.** `claude --resume` does not inherit it; forget it and the plugin's commands and every gate are gone, while the project manager's role text is still in the conversation — and nothing in the transcript shows it. For a session started with `--agent poundlock:at-pm`, the CLI also prints `Continuing with the default tools and system prompt — the agent's tool restrictions no longer apply.`, and the tool-surface limits go with it. With a local-scope install the same holds for directories: resume only in the project directory that holds the install.

> [!CAUTION]
> **Don't toggle the plugin with `claude plugin disable` or `claude plugin enable` while sessions are open.** A session's tool surface is fixed for its lifetime, and disabling does not hand it back; whether an open session's commands and gates follow the switch is not guaranteed. End the session when you are done, and uninstall when you no longer need it.

> [!NOTE]
> **Expect frequent prompts in the default permission mode.** Every file write and command asks for your confirmation, and since the plugin lives outside your project folder, the project manager and some roles also ask before reading the plugin's own instructions. Deny one of the project manager's requests and that turn stops and waits for you — say “continue” and it picks up where it stopped. Auto mode cuts the prompts down.

> [!NOTE]
> **Background sessions in a git repository** (`claude --bg`, agent view): set `"worktree": {"bgIsolation": "none"}` in the project's `.claude/settings.local.json` first (it applies to you only; putting it in `.claude/settings.json` changes it for every collaborator). Otherwise the platform blocks the background session's writes to the project directory, and the project manager stops at its first self-check and tells you. Foreground sessions and the desktop app are unaffected; the team does not work in worktrees.

> [!NOTE]
> **Agent teams teammates are not supported.** With agent teams (experimental) on, team roles must still be dispatched as subagents: a dispatch with a `name` starts a teammate, whose stop the gates cannot see, so the dispatch whitelist refuses it.

> [!NOTE]
> In a project that uses the team, the gates refuse writes whose target they cannot pin down: network paths (unless the project sits on that same share), Windows paths with a stream suffix or a segment ending in a dot or space, and device paths without a drive letter; with the project on a network share, local-drive paths are refused too. Write to such locations yourself.

> [!NOTE]
> On the project manager's own calls, when a gate cannot tell how to rule (for example, the run state cannot be read, or the recorded stage is not in the stage chain), it tells the project manager how to fix it and shows you a one-line notice. When no run is in progress, each time the project manager dispatches a team role you also see a one-line notice that the dispatch is not gated.
>
> An ordinary pass leaves no record by default. To log one line per gate invocation in the session transcript, start the session with `--settings '{"env":{"POUNDLOCK_GATE_TRACE":"1"}}'`.

## Development

```sh
node --test
```

- Run bare `node --test` from the repository root, with no path argument — Node versions treat one differently, and on some of them tests are missed and a phantom failure is reported.
- **A push to `main` that bumps the version is the release.** A change to anything the plugin loads must bump the middle digit of `version` in `.claude-plugin/plugin.json`, because that string is all `claude plugin update` compares. Docs- or tests-only changes do not bump it and ship with the next release. A digit may go past 9 (9.9.x is followed by 9.10.0); versions never go backwards. Each bump adds a line at the top of `CHANGELOG.md` saying what changed; after a push to `main`, CI tags the version and publishes its GitHub release.
- CI runs the full test suite on Linux, macOS and Windows; pushes and pull requests to `main` also check that the version was bumped as described above. Push a feature branch and wait for CI to pass before merging into `main` and pushing.
- The test suite needs Node 22 or later — the Node minimum under Installation applies to the gates only. A separate CI job runs the whole suite with the gates on that minimum version, so code under `hooks/` must not use Node APIs newer than it.
- Design notes and measurement records live under `docs/`.

## License

MIT — see [LICENSE](./LICENSE).

---

<a id="chinese"></a>

<div align="center">

# poundlock

**十角色软件开发团队 —— 一个 Claude Code 插件**

敲一条命令，你的会话就成为项目经理：分层派发任务，执行顺序由门禁强制，业务验收独立成线。

[![version](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fpoundlock%2Fpoundlock-skills%2Fmain%2F.claude-plugin%2Fplugin.json&query=%24.version&label=version&color=blue)](.claude-plugin/plugin.json) [![license](https://img.shields.io/github/license/poundlock/poundlock-skills)](./LICENSE) ![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-D97757)

[English](#poundlock) · **简体中文**

</div>

**状态：** 十角色、阶段链 `S1`–`S8` 已在真实项目上完整跑通（`--plugin-dir` 加载方式下）；通过 GitHub 安装时的加载、命令与六道门禁也已逐项验证。

## 特性

- 🧭 **敲命令才成为项目经理**：新开的会话是平常的 Claude Code；敲一条团队命令，这个会话就成为项目经理，之后你只跟它对话。它把你的需求逐字冻结成契约，再分层派给产品、架构、实现、测试与验收各角色。
- 🚦 **顺序由门禁强制**：六道 hook 门禁——派发白名单、前置就绪、写路径隔离、契约保护、交付物核验、返工预算——拦下越级派发、越界写入，以及跳段、没交齐就推进。
- ✅ **业务验收独立成线**：测试之外，还有一道对着你的原话逐条核对的业务验收。
- 👀 **过程看得见**：在桌面应用里，每个角色的完整过程都能单独查看；同一阶段的角色并行干活。
- 📦 **零 npm 依赖**：纯插件，只要 PATH 上有 Node；不起服务、不监听端口。

## 安装

在要让团队干活的**项目目录**下执行：

```sh
claude plugin marketplace add poundlock/poundlock-skills --scope local
claude plugin install poundlock@poundlock --scope local
```

装好后，这个目录里新开的会话就是平常的 Claude Code：工具齐全，门禁不拦它的正常工作。要用团队，在会话里敲下面[使用](#使用)里的一条命令，这个会话就成为项目经理。插件只对这一个项目生效，不影响别的项目。

> [!WARNING]
> **安装命令要带 `--scope local`。** `install` 不带它、或者在 `/plugin` 面板里选了默认的第一项，装的是 user 作用域：这台机器上此后开的每一个会话、不分项目，都挂着门禁的 hook，每一轮多一行提醒，哪个项目里都敲得出团队命令。装错了就执行 `claude plugin uninstall poundlock@poundlock`（不带 `--scope`，卸的就是 user 作用域那一份），再照上面重装。`marketplace add` 不带它，只是把市场登记在 user 一层，不装插件。

**前提**：

- **Node 16.9 或更新**，而且要在 Claude Code 启动时的 PATH 上——门禁就是用它跑的。原生安装的 Claude Code 自己不需要 Node，所以要单独确认。桌面端和 IDE 起的会话用的是它们自己的环境，不一定和你终端里的一致；装完或换了 Node，要重开 Claude Code（桌面端要完全退出再打开）。
- **Claude Code 2.1.325 或更新**。桌面端保持应用为最新即可。
- **原生 Windows 上要装 Git for Windows**。团队角色跑命令只用 `Bash`（Git Bash）；没装的话 Claude Code 只给 PowerShell，角色装依赖、编译、跑测试都做不了，项目经理会停下来告诉你。

Node 找不到、旧到门禁起不来，或者 hooks 被关掉时，平台不拦任何调用，门禁一道都不生效，界面上至多一行不起眼的灰字。所以项目经理在 `/poundlock:at`、`/poundlock:at-tweak`、`/poundlock:at-resume`、`/poundlock:at-init`、`/poundlock:at-skills` 开头，以及之后你每发一条消息、它这一轮第一次派发或写 `.poundlock` 之前（续会话之后也一样），都会做一次**门禁自检**：故意写一个门禁一定会拦下的文件。每次自检都会在界面上留下一条被拦下的写入（显示为一条错误），内容以「门禁自检：在线」开头——那就是自检，属预期。门禁没拦下它，项目经理会停下来，告诉你怎么查。`/poundlock:at-status` 只读，不做这项检查。

Node 起得来但太旧时，门禁会拒绝每一次派发与写入，并写明要装哪个版本。自检不核 Claude Code 的版本：版本不够时，敲了团队命令可能没让会话成为项目经理（自检会说这个会话不是项目经理会话），也可能自检通过、分层派发却走不通——所以要自己确认，终端里用 `claude --version`，桌面端保持应用为最新。

**更新**——版本号变了才会拉到新版，已经开着的会话要重开才生效。从更早的版本升级上来的：升级之后新开的会话不再自动是项目经理，要用团队就敲[使用](#使用)里的命令。每一版改了什么写在 [CHANGELOG.md](CHANGELOG.md)，每一版都打了对应的 tag（`v` 加版本号）。更新最好放在两趟之间；进行中的那一趟更新之后可以接着跑，万一被门禁拦得没有出路，另起一趟（`/poundlock:at`）。

```sh
claude plugin update poundlock@poundlock --scope local
```

**卸载**：

```sh
claude plugin uninstall poundlock@poundlock --scope local
```

卸载不会移除市场，也不会删掉 `~/.claude/plugins/cache/` 下的插件副本。要彻底清理，再执行 `claude plugin marketplace remove poundlock --scope local`，并手动删掉那份缓存。

<details>
<summary>不安装，直接从本地克隆加载（开发用）</summary>

```sh
claude --plugin-dir /path/to/poundlock
```

用这种方式时，每次续会话都要带上这个参数，见[已知边界](#已知边界)。

</details>

## 使用

### 命令

在会话里敲下表任一条命令（`/poundlock:at-status` 除外），这个会话就成为**项目经理会话**——门禁按会话记下它，由项目经理接手——直到会话结束或 `/clear` 为止。要普通会话就新开一个。最好在刚开的会话里起一趟：敲命令之前对话里已有的内容，都会跟着进项目经理会话。

| 命令 | 作用 |
|---|---|
| `/poundlock:at-init` | **先跑它，每个项目一次。** 勘察项目，写出 `.poundlock/project.json` |
| `/poundlock:at <需求>` | **起一趟 run。** 原话逐字写进契约，从 `S1` 一路带到 `S8` |
| `/poundlock:at-tweak <要改什么>` | **交付之后的小改动。** 项目经理直接派开发角色，改了给你看，你说「可以了，收尾」才跑测试、交付 |
| `/poundlock:at-status` | **看进度。** 只读：当前阶段、产物、返工与待你回答的问题 |
| `/poundlock:at-resume` | **接着跑。** 上下文压缩后或换了会话时，从磁盘恢复这一趟 |
| `/poundlock:at-skills` | **给角色配 skill。** 把本机装的 skill 登记给角色、复制进项目；有新版时先问你再同步 |

需求还没想清楚也可以直接发。`/poundlock:at` 不带需求，或者话里还有几处没说清时，项目经理先问你几个问题（一次一个），整理成一份需求稿给你过目；你选「照这份需求开始」，就照它起这一趟，契约里记的是这份需求稿。话已经说清楚的，直接开始。

在别处想好的需求（比如在没装 poundlock 的会话里用 superpowers 头脑风暴出的设计文档），只贴要做什么、给谁用、做完是什么样子、不做什么，不要整份贴：贴在 `/poundlock:at` 后面的每一句都会被当成你的原话。

小改动用 `/poundlock:at-tweak`：几个会话可以同时各跑一趟微调，门禁记下每一趟里开发角色改过的文件，另一趟再改同一个文件会被拒（后来的那一趟要等先改的那一趟收尾；用 Bash 改的文件门禁不记）。开着微调的时候起不了完整的一趟，开着完整的一趟时也起不了微调。哪一趟不想做了可以放弃：项目经理列出改过的文件、问你退不退回，你选「放弃这一趟」，它就冻结，不再挡别的。

### 一趟 run 怎么走

<!-- 阶段与角色的真源是 stages.json；这张图的箭头数由 tests/readme-sync.test.mjs 钉成与阶段数相等 -->
```mermaid
flowchart TB
    R([你的需求]) --> plan
    subgraph plan [规划]
        direction LR
        C[契约<br/>项目经理] --> P[产品设计<br/>产品 · UI] --> A[技术方案<br/>架构师] --> D[派发裁决<br/>项目经理]
    end
    plan --> build
    subgraph build [执行]
        direction LR
        I[实现<br/>后端 · 前端 · UI<br/>iOS · Android] --> Q[测试] --> V[业务验收] --> S([交付<br/>项目经理])
    end
```

实现阶段的角色由架构师分发，项目经理不越级派发；同一阶段的角色并行干活。谁能派谁以 `roster.json` 为准，每一段谁来做、交什么以 `stages.json` 为准。

技术方案里，架构师把实现拆成任务计划：每个任务写清归哪个实现角色、依赖谁、改哪些文件、用哪几条测试证明做完了，你的每条完成标准和裁决都要落到某条测试上。实现时每个实现角色是一条车道，车道之间并行、车道之内按任务一个个做；每个任务做完，架构师当场核对，被别的任务依赖的和高风险的再请测试角色单独评审。测试没过时，测试角色先定位根因，标出是哪个任务（或者两个任务之间的接口、方案、需求）的问题，项目经理只把出问题的那几个任务退回去重做。

实现角色为每一条新行为写自动化测试；测试角色只跑、不写，缺测试判不通过，退回实现阶段补。不写测试只有两种情形：这一次没有新行为，或者你说过不要（在需求原话里，或者之后答复的问题里）。这一趟之前就挂着的用例照样算没过，除非你同样说过它们不算；没说过的，项目经理会问你要不要照现状交付。

交付之后这一趟就收口了：不再回退，也不再派人。接着要改动或修复，用 `/poundlock:at <改动>` 另起一趟（新的契约、新的返工预算）。返工时，测试、验收与交付报告一律重新出，不沿用上一轮的。

### 什么时候会问你

项目经理是唯一会跟你说话的角色，只在下面这几类事上停下来问你：

| 类别 | 情形 |
|---|---|
| 敏感操作 | 凭据密钥、花钱、对外发布、删改非本趟产出的文件或数据、`git push`、改 CI/CD 或生产配置、动工作树或历史的 git 命令、结束不是它自己起的进程 |
| 契约冲突 | 某个角色说照你的原话做不到，或者要做的超出你的原话，或契约里的两条没法同时满足 |
| 需要取舍 | 两个方案都满足契约但不能兼得，而且差别你感受得到 |
| 需求缺口 | 需求自相矛盾或缺关键信息，怎么猜都可能白做 |
| 返工用尽 | 返工次数用完了还不通过 |
| 环境阻塞 | 缺工具、服务或权限，构建或测试跑不起来，交不出来或验证不了 |

每次提问都会引用契约原文，给出 2–4 个具体选项、各自的后果和它的推荐；你的回答会作为修订写进契约。技术选型、裁掉哪些角色、代码风格这类事，它自己决定；只是要把测试整个裁掉（验收也就跟着没了）的，除非这一次只动了文档、或者你说过这一趟不要测试，它会先问你。

另外，上一趟还没走完你又起了一趟新的，它会先问你接着跑哪一趟；项目在 git 仓库里时，初始化还会问一次要不要把 `.poundlock/` 加进 `.gitignore`。
一趟只归起它的那个会话：在另一个会话里再起 `/poundlock:at`，不会另起一趟，它会问你这次是不是要补充给那一趟，是就请你回原来那个会话去说；原来那个会话已经关了，在新会话里用 `/poundlock:at-resume` 明确接手。收口时，团队记下来、还在跑的服务，它会列出来问你要不要停；命令行里带着项目文件夹名的其他进程只列给你看，不动。

测试或验收没过时，只有选项「照现状交付」会被门禁记成照现状交付的批准，在对话里单独发一条只写这一句的消息也算；批准只对那一刻的测试报告或验收结论有效。

返工用尽时，只有选项「再返工一轮：回到 <段>」会被门禁记成再来一轮的批准；在对话里单独发一条只写这一句的消息也算——会话问不了你时（后台会话、不带权限提示的 `-p`），这是唯一的路。

### 产物在哪

```text
.poundlock/
├── project.json         勘察结果：各角色能写的目录、可用角色、构建与测试命令
├── reach.json           算上派发之后，各角色实际能写到的地方
├── current-run          当前这一趟的 run id
├── pm-sessions.json     哪些会话是项目经理会话：你在哪个会话里敲过团队命令（门禁自己记）
├── user-words.json      你最近一次在 /poundlock:at 后面写的原话，或者批准的需求稿（门禁自己记）
└── runs/<run_id>/
    ├── 00-contract.md   契约：你的原话与修订记录
    ├── …                各阶段的产物（实现阶段每个执行角色各一份）
    ├── 05-review/       实现阶段里任务评审的结论（评审过的任务各一份）
    ├── approvals.jsonl  你批准过的额外返工轮与照现状交付（门禁自己记）
    ├── contract-base.json 门禁记下的契约基线：你的原话，每次改需求时验证段结论的样子
    ├── delivered.json   门禁记下的已交付产物快照
    ├── dispatches.jsonl 门禁记下的派发：谁在哪一段被派出去、拦过它几回
    ├── state.json       这一趟的账本
    ├── user-words.json  这一趟的需求原话（门禁记下，契约第 1 节对着它核）
    └── writes.jsonl     门禁记下的子代理写过的项目文件（推进出实现阶段时对照任务计划）
```

代码本身写进 `project.json` 分给各角色的目录里。

`.poundlock/` 建议加进 `.gitignore`（初始化时项目经理会先问你）：既不进版本库也不忽略的话，`git clean -fd`、`git stash -u` 会把进行中的 run 一起清掉或藏起，门禁随之失效；提交进了版本库的话，`git stash`、`git checkout -- .` 会把 `state.json` 倒回提交时那一版，返工计数一起清零。

## 怎么看每个角色

在桌面应用里，项目经理就是你敲了团队命令的那个会话，其余角色是它派出去的子代理。每次派发在对话里收成一行灰色小字（如「Ran an agent, finished 6 background tasks」）：

1. **点那一行**，右侧打开 Background tasks 面板：每个角色一条（包括架构师再派出去的下级），显示状态、用时、用量与工具调用次数。
2. **点某一条的 View transcript**，查看这个角色的完整过程：拿到的任务、读了哪些文件、改了什么、跑了什么命令、交回的报告。

角色只能看、不能直接对话，有问题会报给项目经理，由它来问你；整趟 run 始终是一个会话。项目经理用这个会话的模型（桌面应用里就是你选的那个），其余角色用 `sonnet`。

命令行里想要工具面由平台锁住的项目经理，可以用 `claude --agent poundlock:at-pm` 起会话：这样起的会话一开始就是项目经理，默认用 `sonnet`（见 `agents/at-pm.md`），可以用 `--model` 覆盖；它的工具面见[已知边界](#已知边界)。

## 已知边界

> [!WARNING]
> **这不是沙箱。** 写路径隔离按 `project.json` 的 `paths` 管项目经理以外的各个角色：在 run 目录之外，只能写划给自己的前缀，没有条目就哪都写不了——按设计不认领目录的 `at-qa` 与 `at-acceptance` 也一样，它们只写 run 目录里自己那份产物。划给一个角色的目录不连带它下面的 `CLAUDE.md`、`CLAUDE.local.md`、`.claude/`、`.git`——要写这几处，得把它们本身划过去（先问你）；目录下面另建 `.poundlock/` 谁都不行。`Bash` 没有任何门禁看着，而执行角色保留它来构建和测试。项目经理在实现之前（实现中有角色被拒时也会）照架构方案往 `paths` 里补前缀（只加不删；落在 `.claude/`、CI/CD、凭据这类位置的先问你；补了什么会告诉你），这些前缀留给以后各趟。

> [!WARNING]
> **项目经理会话保留你平常的工具，门禁只拦下几样。** 敲过团队命令的会话照样用得了 MCP 工具与网页搜索、抓取；门禁拦下 Skill、SendMessage、ListAgents、EnterWorktree、Workflow 这五样工具，它们能绕开派发门禁起或续子代理、或者换工作树。能改动的范围与普通会话相当，把项目经理限制在目标项目里的是角色说明，不是工具权限。别的插件带的 skill 它因此调不起来，你自己敲的斜杠命令不受影响。命令行里带 `--agent poundlock:at-pm` 起的会话，工具面由平台锁在 `Agent(...)`（受派发白名单约束）、`AskUserQuestion`、`Bash`、`Read`、`Glob`、`Grep`、`Write`、`Edit`：它拿不到 MCP 工具与网页搜索、抓取（WebSearch、WebFetch），也没有 Skill 工具。要让角色用上你自己装的 skill，用 `/poundlock:at-skills` 登记给它们：整份复制进项目，角色按清单读来用；skill 是别人写的指令，登记给谁谁就照着做，同步新版之前会先给你看改了什么。团队里只有 `at-ui` 多一组看页面用的浏览器工具：你装了官方插件市场的 Playwright 插件，它就在本机打开自己起的页面截图看效果（会弹出一个浏览器窗口，截图留在项目根的 .playwright-mcp/ 下），没装就照实说没看过；其余角色都拿不到 MCP 与网页工具——每个角色只拿自己清单里的工具。按上面的方式安装，影响范围只在安装它的那个项目目录。

> [!NOTE]
> **普通会话里门禁不拦正常工作，但团队的事做不了。** 没敲过团队命令的会话派 `Explore` 这类子代理、写项目文件都照常；只是用 Edit、Write 写不了 `.poundlock/` 下的文件，也派不了团队角色，被拒时理由里说要敲哪条命令。插件在你每条消息后面加一行以 `poundlock reminder:` 开头的英文提醒，它只对项目经理会话说话，普通会话里可以不管。

> [!NOTE]
> **设置里的 `agent` 键会让会话当不成项目经理。** 用户、项目或本地设置里写了 `agent` 键（或者起会话时带了别的 `--agent`），会话的身份就是那个 agent，敲团队命令也成不了项目经理会话，团队跑不起来（门禁会说出来）：去掉那一项设置，或者起会话时改带 `--agent poundlock:at-pm`。

> [!NOTE]
> **项目的 `CLAUDE.md` 引了很大的文档时，项目经理所在的主会话照样整份读它**（团队里的其余角色不自动带它，开工时只读项目根那一份）：在项目的 `.claude/settings.local.json` 里用 `claudeMdExcludes` 排除那几份文件（只对你自己生效）。

> [!IMPORTANT]
> **用 `--plugin-dir` 加载时，续会话要带上它。** `claude --resume` 不会继承这个参数；忘了带，插件的命令与全部门禁随即失效，对话里却还留着项目经理的角色说明，转录里看不出来。带 `--agent poundlock:at-pm` 起的会话，CLI 还会打印 `Continuing with the default tools and system prompt — the agent's tool restrictions no longer apply.`，工具面的限制一起没了。按 local 作用域安装时同理：只在安装它的项目目录里续会话。

> [!CAUTION]
> **会话开着时不要用 `claude plugin disable` 或 `claude plugin enable` 开关插件。** 一个会话的工具面在它的生命周期内是固定的，disable 不会把它还回来；已经开着的会话里，插件的命令与门禁会不会跟着开关，没有保证。用完就结束会话，不再需要就卸载。

> [!NOTE]
> **默认权限模式下会频繁弹窗。** 每次写文件、跑命令都要你确认；插件装在项目文件夹之外，项目经理和部分角色读插件自带的说明也要确认。在权限确认里拒掉项目经理的一次请求，这一轮就停下等你——说一句「继续」它会接着做。嫌弹窗多可以用 auto 模式。

> [!NOTE]
> **在 git 仓库里用后台会话**（`claude --bg`、agent view）跑团队，先在项目的 `.claude/settings.local.json` 里设 `"worktree": {"bgIsolation": "none"}`（只对你自己生效；写进 `.claude/settings.json` 会改到所有协作者）。不设的话，平台会拦下后台会话对项目目录的写入，项目经理第一步自检就停下来告诉你。前台会话与桌面端不受影响；团队不进 worktree。

> [!NOTE]
> **不支持 agent teams 的 teammate。** 开了 agent teams（实验功能）时，团队角色仍要作为子代理派出去：带 `name` 的派发会起成 teammate，门禁看不见它停下，派发白名单会拒掉这类派发。

> [!NOTE]
> 在用着这支团队的项目里，门禁会拒绝它认不出指向哪个文件的写法：网络路径（项目不在同一个共享上时）、带流后缀或以点、空格结尾的 Windows 路径、不带盘符的设备路径；项目放在网络共享上时，写本地盘路径同样被拒。需要写这些位置时由你自己来写。

> [!NOTE]
> 项目经理自己发起的调用上，门禁判不出这次该怎么判时（比如运行状态读不出来、阶段记录不在阶段链里），会告诉项目经理怎么修，并在界面上给你一行提示。没有进行中的 run 时，项目经理派团队角色，界面上也会有一行提示，说明这次派发不受门禁约束。
>
> 正常放行默认不留记录。要让每次门禁调用都在会话转录里留一行，起会话时加 `--settings '{"env":{"POUNDLOCK_GATE_TRACE":"1"}}'`。

## 开发

```sh
node --test
```

- 从仓库根目录直接跑 `node --test`，不要带路径参数——不同版本的 Node 对路径参数处理不一样，有的版本上会漏掉测试，并报一个假的失败。
- **推 `main` 且挪了版本号才是发布。** 改到插件会加载的文件，要挪 `.claude-plugin/plugin.json` 里 `version` 的中间一位：`claude plugin update` 只比这个字符串。只改文档或测试的不挪，跟下一版一起发；某一位长到 10 照常往上数，不往回挪。每挪一次，在 `CHANGELOG.md` 最上面加一行写这一版改了什么；推 `main` 之后 CI 按版本号打 tag、发这一版的 GitHub Release。
- CI 在 Linux、macOS、Windows 上跑全部测试；推 `main` 或向 `main` 提 PR 时还会核版本号是否按上一条挪了。先推功能分支、等 CI 全绿，再合进 `main` 推送。
- 跑测试要 Node 22 或更新——安装一节写的 Node 下限只管门禁。CI 另有一个作业把门禁换到那个最低版本上跑全部测试，所以 `hooks/` 下的代码不能用比它更新的 Node API。
- 设计记录与实测记录在 `docs/` 下。

## 许可

MIT — 见 [LICENSE](./LICENSE)。
