# Architecture
- `src/core/parser.js` — local fast-path (scroll/type/keys), no model wait.
- `src/core/prompt.js` — one strict JSON step contract, 0-1000 grid.
- `src/core/providers.js` — Gemini / OpenAI / Ollama request builders (BYOK).
- `src/core/safety.js` — risky detection in 4 languages, deny-by-default approval.
- `src/core/coords.js` — grid-to-pixel conversion, screenshot downscaling.
- `src/core/undo.js` — honest inverse of the last finished run; clicks refused.
- `src/core/loopguard.js` — repeat/ping-pong detection before a stuck click.
- `src/core/queue.js` — task queue with progress; unfinished jobs stay queued.
- `src/core/agent.js` — injected-dependency loop, mock-tested, dry-run support.
- `src/main/` — Electron shell: hotkey, overlay, desktopCapturer, PowerShell user32 mouse/keyboard (Windows).
- `src/renderer/` — overlay UI, settings, optional Web Speech voice input.
Honest limit: the Electron/Windows shell must be smoke-tested on a real Windows PC (`npm install && npm start`); core logic is unit-tested everywhere.
