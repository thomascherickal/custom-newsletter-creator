# Custom Newsletter Creator

An installable Progressive Web App (plain HTML, CSS and JavaScript, no build step) that helps anyone create a newsletter on any topic, design it in one of six looks, and ship it to Kit or to the AI tool they already use. It is free to host and run, and everything you save is encrypted on your own device.

By [The Digital Futurist](https://thedigitalfuturist.com) - [thomascherickal.com](https://thomascherickal.com)

## The Six-Stage Workflow

1. **Topics, theme and images** - name the newsletter and upload your own logo (PNG, JPG, SVG or WebP, transparency kept). Pick from 162 topic categories (including cutting-edge developer & Generative AI topics, research & feed sources, and popular general-interest topics, with an NSFW/adult-content guard on custom topics). Each category fills in its 5 subcategories as ready-made sections. Pick a one-click look (Light, Dark, Playful, Professional, Artistic or Techno) or one of 15 palettes (light, dark and auto) and email-safe fonts, then upload, drag in, link, search (Openverse) or generate images.
2. **Sections** - edit the auto-filled sections (starter text is flagged until you replace it), reorder, duplicate, tick what goes in, add a call-to-action block, or draft a topic or the whole issue with AI.
3. **Layout, sending and list** - six layouts, five delivery routes, and a planner that lists upcoming issue dates and exports them to your calendar. Every import is checked before anything is added: invalid addresses, likely typos (gmial.com becomes gmail.com), role addresses, disposable domains, duplicates, people already on the list, people on your do-not-email list, and a consent column if your CSV has one. You record how people agreed, where and when. Each reader is marked Confirmed, Asked or Need permission. You can send a ready-made permission request, mark replies as confirmed and export a consent log. Only confirmed readers are ever sent to.
4. **Sponsor** - a roster of sponsors with their product, content, logo, product image, links, socials and button. A 14-day calendar allows exactly one sponsor per day; the issue date picks the sponsor shown. You can fill open days in rotation. The sponsor block comes in three looks (card, minimal, image beside text) and three placements, is labelled "Sponsored", and falls back to your own call to action on days with no sponsor.
5. **Live preview** - the real email in a desktop or mobile frame. Adjust palette, accent, background, content-area and text colours, line spacing, masthead (plain, colour band, framed), topic headings (rule, underline, pill, numbered, plain), dividers, footer link style and alignment, logo size and placement, greeting, sign-off, forward-to-a-friend line, image shadows, layout, fonts and spacing. You can also type straight into the preview.
6. **Finalize and ship** - pre-flight checks (subject, spam-trigger words, links, starter text, permission, postal address, sponsor labelling, unsubscribe link, images, alt text) and a 100-point issue score. Set the sender, sign-off, subscribe link and footer links: 32 platform presets, 17 links in the sample. Then ship through Kit, an AI agent, a webhook, export or your email app.

## Sign-In and Recovery

- **First run:** enter an email and choose an 8-digit PIN. The email only names your folder on this device. Nothing is sent.
- **Reset PIN:** you are shown a secret 8-digit reset PIN once. Write it down. It is the only way back in if you forget your PIN.
- **Forgot PIN:** choose "Forgot PIN?", enter the reset PIN and pick a new PIN. Your work is kept and you get a new reset PIN.
- **Account:** change the PIN, set the idle lock (15 minutes by default), save or restore an encrypted backup, or delete the user.
- **Coming from the password version:** set a PIN, and the app moves your saved newsletter in. It may ask for the old password once.

An 8-digit PIN keeps out anyone who picks up your device. It would not stop a determined attacker who has a copy of the files and time to try every PIN. See [ADR 0001](docs/adr/0001-pin-sign-in-and-encrypted-folders.md).

## App Features

- **Six app themes:** Light, Dark, Playful, Professional, Artistic and Techno. Each has its own type, shape and backdrop, picked with one tap from the header or the sign-in screen. Text always reaches 4.5:1 contrast and control outlines 3:1, including with your own colours
- **Find:** Ctrl or Cmd + K jumps to any stage, action, theme or section
- **Library:** keep finished issues, templates or a second newsletter. Your current draft is always kept before another one opens
- **Ideas:** save links and thoughts, then add them as sections. On a phone, the installed app appears in the Share menu
- **Issue score:** reading ease, subject, preheader, length, links and contrast, worked out on your device
- **Undo and redo** (Ctrl or Cmd + Z, Ctrl or Cmd + Y), Alt + arrows to move between stages, Ctrl or Cmd + S to save the project file, ? for the shortcut list
- **Kit:** test the connection and load your tags to target a broadcast. Only readers with confirmed permission are added

The full list of what was built, and what keeps it free, is in the [ten-phase plan](docs/ten-phase-plan.md).

## Run It

Any static host works. Locally:

```
cd "/home/thomas/Projects/Apps/Newsletter Creator"
python3 -m http.server 8080
```

Open http://localhost:8080 and use the browser's Install option (or the Install app button) to add it as an app. It works offline after the first visit.

Free hosting options: GitHub Pages, Cloudflare Pages or Netlify - upload the folder as is. Sign-in needs https or localhost.

## Test It

The app has no dependencies. The tests use Node 22 and two development packages:

```
npm ci
npm test
```

## Integrations

| Route | What it does | Needs |
|---|---|---|
| Kit | `POST /v4/subscribers` for each reader, then `POST /v4/broadcasts` as a draft or scheduled send | A Kit V4 API key (Settings > Developer > V4 Keys). Kit's API allows browser requests, so no server is needed |
| AI (API keys only) | Draft topics, draft the whole issue, suggest subject lines, polish the intro | Your own API key per provider: OpenRouter (live list of 490+ models, grouped by vendor), OpenAI, Anthropic, Gemini, Mistral, Groq, xAI, DeepSeek, Together, Ollama, LM Studio or a custom endpoint. Providers may bill your own account |
| AI agent hand-off | A Markdown brief with subject, recipients, HTML and plain text, asking the agent to confirm before sending | An agent with an email connector (Claude, ChatGPT, Gemini and others) |
| Webhook | POSTs the issue as JSON to Zapier, Make, n8n or your server | An endpoint that accepts browser requests (CORS) |
| Export | HTML, Markdown, plain text and a project file | Nothing |

Cloud AI providers connect with your own API key only. The app never uses the allowance of an AI subscription, such as a Claude plan.

API keys stay on this device, in your encrypted vault (opened with your PIN). They are never written into project files, stage files, backups, exports or webhooks. The Kit (formerly ConvertKit) V4 key has its own section.

## Files

```
index.html               App shell
manifest.webmanifest     PWA manifest
sw.js                    Service worker (offline app shell)
css/themes.css           The six app themes and bundled fonts
css/app.css              App styles
js/data.js               Palettes, looks, fonts, layouts, sample issue
js/catalog.js            162 categories x 5 subcategories, NSFW guard, social platforms, sample sponsors
js/render.js             Email-safe newsletter renderer, sponsor block, Markdown and text export
js/integrations.js       AI providers, Kit v4 API, webhook payload
js/appearance.js         App theme picker and custom colours
js/themestrip.js         One-tap theme swatches in the header and on the sign-in screen
js/lists.js              Import checks, permission tracking, consent log
js/sponsors.js           Stage 4: sponsor roster and one-per-day calendar
js/vault.js              Users, PINs, encryption and storage
js/auth.js               Sign-in, reset and lock screens
js/legacy.js             Moves in work from the password version
js/persistence.js        The current draft as six encrypted stage files
js/library.js            Library and ideas inbox
js/quality.js            Issue score and subject ideas without AI
js/planner.js            Upcoming issues and calendar file
js/account.js            Account panel and encrypted backup
js/palette.js            Command palette
js/app.js                Six-stage workflow UI
fonts/                   Bundled fonts (SIL Open Font License, see fonts/LICENSES.txt)
test/                    Automated tests, including the zero-cost guard
docs/                    Ten-phase plan and decision records
icons/                   App icon, and The Digital Futurist logo for newsletters
LICENSE                  MIT license
```

## Notes

- Uploaded and generated images are embedded in the email. Gmail and some other apps hide embedded images, so swap them for https image links before a real send.
- Body text accepts `**bold**`, `*italic*`, `- ` bullet lines and `[text](https://link)`.
- With Kit, "Use Kit's own unsubscribe link and address tags" inserts `{{ unsubscribe_url }}` and `{{ address }}`, which Kit requires before a broadcast can send.

## License

Released under the [MIT License](LICENSE). Copyright (c) 2026 Thomas Cherickal (The Digital Futurist). Free to use, copy, modify and distribute.
