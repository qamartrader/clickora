# Clickora

**Talk. It clicks.** — free open-source voice + screen agent for Windows.
Hindi · Roman Urdu · Urdu · English — all languages supported.

![Clickora demo](assets/demo.gif)

Say *"Chrome mein YouTube kholo"* or *"open the blue button"* and Clickora
looks at your screen, finds the target, and clicks, types or scrolls for you.
Risky actions (send, delete, pay, install, shutdown) always ask first.

[![CI](https://github.com/qamartrader/clickora/actions/workflows/ci.yml/badge.svg)](https://github.com/qamartrader/clickora/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/qamartrader/clickora)](https://github.com/qamartrader/clickora/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

## Why Clickora

- **Your language.** Commands in Hindi, Roman Urdu, Urdu script and English.
- **Fast.** Global hotkey (`Ctrl+Shift+Space`), tiny overlay, screenshot only
  when a command needs eyes, local fast-path for scroll/type/keys so obvious
  commands never wait for a model.
- **Bring your own key, or none.** Gemini (free key), OpenAI, or fully local
  Ollama vision models. Keys are saved only on your PC.
- **Safe by default.** Send/delete/pay/install/shutdown steps need explicit
  approval, denied by default. Dry-run mode shows steps without clicking.
- **Private mode.** Restrict what Clickora may look at.
- **Audit journal.** Every run is recorded locally — type *"history dikhao"*
  to see what was clicked, denied or dry-run. Typed text is never stored.
- **Stop anytime.** Say *"ruk jao"*, press `Esc Esc`, or hit ■ — Clickora
  cancels before the next click and journals it. No runaway agent.
- **Routines.** Teach it once: *"routine banao subah: Chrome kholo; neeche scroll"*,
  then *"routine subah chalao"* runs every step. Stored only on your PC;
  risky or nested steps are refused, and *"ruk jao"* stops the chain.
- **Scheduled routines.** *"routine subah roz 9 baje chalao"* — the routine
  runs itself every day at that time while Clickora is open. *"schedules
  dikhao"* lists them, *"routine subah band karo"* turns one off. Scheduled
  runs can never approve a risky step on their own.
- **Loop Guard.** If the model tries the same click a third time, or
  ping-pongs A-B-A-B between two spots, Clickora stops before the stuck
  click and journals it as `loop_stopped` — no wasted steps or API calls.
- **Undo last.** Say *"wapas karo"* / *"undo karo"* — the last finished run
  is reversed when that is honestly possible (scroll flips, typed text is
  removed by count, Tab goes back). Clicks are refused plainly instead of
  guessed, because Clickora cannot know what a click changed.
- **Task queue.** Line up jobs in one breath: *"queue mein dalo Chrome kholo;
  neeche scroll"*, then *"queue chalao"* runs them one by one with visible
  progress (Kaam 2/3). *"queue dikhao"* lists pending jobs, *"queue saaf
  karo"* clears them. If one job does not finish, the rest stay queued
  instead of running blind; risky or nested steps are refused.
- **Spoken replies.** Optional PC-voice answer when a task finishes or an
  approval is denied — no key, no network.

## Install

```powershell
git clone https://github.com/qamartrader/clickora.git
cd clickora
npm install
npm start
```

Press `Ctrl+Shift+Space`, add your Gemini key (free) or pick local Ollama in
Settings, then talk or type. Windows installer: `npm run pack:win`.

## How it works

1. You speak or type an instruction.
2. Clickora screenshots the screen (downscaled for speed) and asks your chosen
   vision model for ONE step as strict JSON on a 0–1000 coordinate grid.
3. The safety gate checks the step; risky steps pop an approval dialog.
4. Clickora clicks/types/scrolls via Windows `user32`, then repeats until done
   (max 8 steps).

## Development

```powershell
npm test   # 24 unit tests: parser, safety, coordinates, providers, agent loop, journal, cancel, routines, schedule, loop guard, undo, queue (mocked)
```

Core logic in `src/core/` is dependency-free and fully unit-tested with mocks.
The Electron shell (`src/main/`) targets Windows; see [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Safety & privacy

- Screenshots go only to the provider **you** picked (or nowhere, with Ollama).
- API keys never leave your PC except to that provider.
- Approval is deny-by-default; no step runs on a timeout or error.
- See [SECURITY.md](SECURITY.md).

## Agent House

Built by [Agent House](https://github.com/qamartrader) — home of AI agents &
automation. Also try [Sonara AI Assistant](https://github.com/qamartrader/sonara)
(voice control + dictation) and [PassForge CLI](https://github.com/qamartrader/passforge-cli).

GitHub: https://github.com/qamartrader · X: https://x.com/malikjani1188 ·
Instagram: https://instagram.com/agenthouse0 · YouTube: https://youtube.com/@AgentHouse0

## License

MIT — free and open source.
