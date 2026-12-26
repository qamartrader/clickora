# Changelog
## v0.2.0 — 2026-12-27
- Audit journal: every run (done, denied, dry-run) is recorded locally in journal.json — say/type "history dikhao" to see the last runs. Typed text and API keys are never stored, only action names and targets.
- Spoken replies (optional, Settings): Clickora answers out loud with the PC voice when a task finishes or approval is denied. No key, no network.
- Tests 10 → 12.
## v0.1.0 — 2026-12-26
- First release: Talk. It clicks. Voice + screen agent for Windows.
- Hotkey overlay (Ctrl+Shift+Space), text always works, voice where supported.
- BYOK vision: Gemini, OpenAI, or local Ollama. Keys stay on your PC.
- Safety approvals (deny by default) for send/delete/pay/install/shutdown.
- Private mode, dry-run mode, local fast-path parser, 10 unit tests.
