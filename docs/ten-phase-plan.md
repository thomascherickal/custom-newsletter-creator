# Ten-Phase Plan

Every phase is free to build, host and run. Nothing here needs a paid plan, a server or a card on file.

| Phase | What it adds | Where | Status |
|---|---|---|---|
| 1. PIN sign-in and recovery | Email and 8-digit PIN, a secret reset PIN shown once, a separate encrypted folder per user, auto-lock, and a move from the old password | `js/vault.js`, `js/auth.js`, `js/legacy.js`, `js/account.js` | Done |
| 2. Six app themes | Light, Dark, Playful, Professional, Artistic and Techno, each with its own type, shape and backdrop | `css/themes.css`, `js/appearance.js` | Done |
| 3. Newsletter looks | The same six moods for the email itself, set in one click, plus four new palettes | `js/data.js` | Done |
| 4. Command palette | Ctrl or Cmd + K finds any stage, action, theme or section | `js/palette.js` | Done |
| 5. Library | Keep many issues and newsletters. Opening, resetting or starting fresh always keeps the current draft | `js/library.js` | Done |
| 6. Ideas inbox | Keep links and thoughts, then turn them into sections. Phones can share pages straight in | `js/library.js`, `manifest.webmanifest` | Done |
| 7. Issue score | A 100-point check of subject, preheader, reading ease, length, links and colour contrast, with no AI | `js/quality.js` | Done |
| 8. Free drafting | Subject ideas without AI, and AI through your own API key only (no subscription use) | `js/integrations.js`, `js/quality.js` | Done |
| 9. Issue planner | Upcoming dates from the frequency, with sponsors, and a calendar file | `js/planner.js` | Done |
| 10. Backup and proof | One encrypted backup file, bundled fonts, safer offline cache, automated tests and a zero-cost guard | `js/account.js`, `sw.js`, `test/`, `.github/workflows/test.yml` | Done |

## What Keeps It Free

- **Hosting:** plain files. GitHub Pages, Cloudflare Pages and Netlify all have free plans that can serve them.
- **Automation:** the one workflow uses a standard GitHub runner, which is free for public repositories. If the repository becomes private again, runs count against the account's free monthly minutes.
- **AI:** API keys only. Ollama and LM Studio cost nothing; cloud providers are optional and bill your own account.
- **Kit:** optional. Export, email app and AI hand-off work without it.
- **Guard:** `test/free.test.mjs` fails if a workflow uses a paid runner or a secret, or if the app starts loading payment code.

## Ideas for Later

- A drag handle for reordering sections
- A/B subject lines through Kit
- Reading RSS feeds, which needs a small free proxy because most feeds block browser requests

## December 2026 Round

500 topics in 25 categories with a grouped, searchable picker; Professional as the default theme; vivid glass gradients in all six themes with contrast tests; phone and tablet layout; API-key-only AI with the live OpenRouter model list and a Kit key section; and a full review (`docs/review-2026-12.md`) with fixes.
