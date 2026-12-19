<div align="center">

<img src="https://avatars.githubusercontent.com/u/358854936?s=200&v=4" width="96" height="96" alt="poundlock">

# poundlock

**A ten-role software development team — as a Claude Code plugin**

Type one command and your session becomes the project manager: it dispatches work through a layered hierarchy, gates enforce the order, and business acceptance runs as its own track.

[![version](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fpoundlock%2Fpoundlock-skills%2Fmain%2F.claude-plugin%2Fplugin.json&query=%24.version&label=version&color=blue)](.claude-plugin/plugin.json) [![license](https://img.shields.io/github/license/poundlock/poundlock-skills)](./LICENSE) ![Claude Code plugin](https://img.shields.io/badge/Claude%20Code-plugin-D97757)

**English** · [简体中文](README.zh-CN.md)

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
