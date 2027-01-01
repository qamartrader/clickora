# Changelog
## v0.8.0 — 2027-01-02
- Task Queue: say "queue mein dalo Chrome kholo; neeche scroll" to line up jobs (max 10, stored locally in queue.json), "queue chalao" runs them one by one with visible progress (Kaam 2/3), "queue dikhao" lists pending jobs and "queue saaf karo" clears them. "queue chalao: Chrome kholo; upar scroll" runs a one-off chain immediately. If a job is denied, cancelled or fails, the remaining jobs stay queued instead of running blind on a changed screen; risky, stop, undo, routine and nested queue steps are refused at add and run time, and a queue step inside a routine is refused too.
- Tests 22 → 24.
## v0.7.0 — 2026-12-31
- Undo Last: say "wapas karo" / "undo karo" (Hindi, Roman Urdu, Urdu, English) and the most recent finished run is reversed when honestly reversible — scroll flips direction, typed text is removed by character count (the journal never stored the text), Tab goes Shift+Tab. Clicks and Enter are refused plainly rather than guessed, dry-run entries are skipped, an undo step inside a routine is refused, and the undo itself is journaled as `undone`.
- Tests 20 → 22.
## v0.6.0 — 2026-12-30
- Loop Guard: the agent stops before a third identical click or an A-B-A-B ping-pong between two spots, journaling the run as `loop_stopped` instead of burning steps/API calls to max steps. Signatures use a coarse coordinate bucket and never include typed text; one honest retry is still allowed.
- Tests 18 → 20.
## v0.5.0 — 2026-12-28
- Scheduled routines: "routine subah roz 9 baje chalao" runs the routine itself every day at that time while Clickora is open; "schedules dikhao" lists schedules, "routine subah band karo" turns one off. Stored locally in schedules.json, marked before running so it can never fire twice in a day, and a scheduled run can never approve a risky step unattended.
- Tests 16 → 18.
## v0.4.0 — 2026-12-28
- Routines: teach Clickora a multi-step job once ("routine banao subah: Chrome kholo; neeche scroll"), run it by name ("routine subah chalao"), list with "routines dikhao". Stored locally in routines.json (max 8 steps); risky, nested or stop steps are refused at save and run time, and "ruk jao" / Esc Esc stops the chain before the next step.
- Tests 14 → 16.
## v0.3.0 — 2026-12-27
- Stop anytime: say/type "ruk jao" / "stop" / "bas karo" (Hindi, Roman Urdu, Urdu, English), press Esc Esc in the overlay, or hit the ■ button — the running task cancels before the next click, and the journal records it as cancelled. Lookalikes like "stopwatch kholo" never cancel.
- Tests 12 → 14.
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
