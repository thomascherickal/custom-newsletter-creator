# Custom Newsletter Creator

An installable Progressive Web App (plain HTML, CSS and JavaScript, no build step) that helps anyone create a newsletter on any topic, design it in light or dark themes, and ship it to Kit or to the AI tool they already use.

By [The Digital Futurist](https://thedigitalfuturist.com) - [thomascherickal.com](https://thomascherickal.com)

## The Six-Stage Workflow

1. **Topics, theme and images** - name the newsletter and upload your own logo (PNG, JPG, SVG or WebP, transparency kept). Pick from 162 topic categories (including cutting-edge developer & Generative AI topics, research & feed sources, and popular general-interest topics, with an NSFW/adult-content guard on custom topics). Each category fills in its 5 subcategories as ready-made sections. Choose one of 11 palettes (light, dark and auto) and email-safe fonts, then upload, drag in, link, search (Openverse) or generate images.
2. **Sections** - edit the auto-filled sections (starter text is flagged until you replace it), reorder, duplicate, tick what goes in, add a call-to-action block, or draft a topic or the whole issue with AI.
3. **Layout, sending and list** - six layouts and five delivery routes. Every import is checked before anything is added: invalid addresses, likely typos (gmial.com becomes gmail.com), role addresses, disposable domains, duplicates, people already on the list, people on your do-not-email list, and a consent column if your CSV has one. You record how people agreed, where and when. Each reader is marked Confirmed, Asked or Need permission. You can send a ready-made permission request, mark replies as confirmed and export a consent log. Only confirmed readers are ever sent to.
4. **Sponsor** - a roster of sponsors with their product, content, logo, product image, links, socials and button. A 14-day calendar allows exactly one sponsor per day; the issue date picks the sponsor shown. You can fill open days in rotation. The sponsor block comes in three looks (card, minimal, image beside text) and three placements, is labelled "Sponsored", and falls back to your own call to action on days with no sponsor.
5. **Live preview** - the real email in a desktop or mobile frame. Adjust palette, accent, background, content-area and text colours, line spacing, masthead (plain, colour band, framed), topic headings (rule, underline, pill, numbered, plain), dividers, footer link style and alignment, logo size and placement, greeting, sign-off, forward-to-a-friend line, image shadows, layout, fonts and spacing. You can also type straight into the preview.
6. **Finalize and ship** - pre-flight checks (subject, spam-trigger words, links, starter text, permission, postal address, sponsor labelling, unsubscribe link, images, alt text). Set the sender, sign-off, subscribe link and footer links: 32 platform presets, 17 links in the sample. Then ship through Kit, an AI agent, a webhook, export or your email app.

## App Features

- The Digital Futurist logo in the header
- Dark mode (default) and a light-grey light mode, switched from the header
- Appearance panel: 8 colour presets, or pick your own primary, secondary, success, link and background colours. Light mode automatically uses darker shades so text stays readable
- Undo and redo (Ctrl or Cmd + Z, Ctrl or Cmd + Y), Alt + arrows to move between stages, Ctrl or Cmd + S to save the project file, ? for the shortcut list
- Autosave in the browser, project files, sample and blank starts
- Kit: test the connection, load your tags to target a broadcast; only readers with confirmed permission are added

## Run It

Any static host works. Locally:

```
cd "/home/thomas/Projects/Apps/Newsletter Creator"
python3 -m http.server 8080
```

Open http://localhost:8080 and use the browser's Install option (or the Install app button) to add it as an app. It works offline after the first visit.

Free hosting options: GitHub Pages, Cloudflare Pages or Netlify - upload the folder as is.

## Integrations

| Route | What it does | Needs |
|---|---|---|
| Kit | `POST /v4/subscribers` for each reader, then `POST /v4/broadcasts` as a draft or scheduled send | A Kit V4 API key (Settings > Developer > V4 Keys). Kit's API allows browser requests, so no server is needed |
| AI providers | Draft topics, draft the whole issue, suggest subject lines, polish the intro | Anthropic, OpenAI, OpenRouter, Gemini, Ollama, LM Studio, any OpenAI-compatible endpoint, or manual copy-and-paste with any chat tool |
| AI agent hand-off | A Markdown brief with subject, recipients, HTML and plain text, asking the agent to confirm before sending | An agent with an email connector (Claude, ChatGPT, Gemini and others) |
| Webhook | POSTs the issue as JSON to Zapier, Make, n8n or your server | An endpoint that accepts browser requests (CORS) |
| Export | HTML, Markdown, plain text and a project file | Nothing |

API keys stay in the browser. They are saved only if you tick "Remember the key on this device", and are never written into project files.

## Files

```
index.html               App shell
manifest.webmanifest     PWA manifest
sw.js                    Service worker (offline app shell)
css/app.css              App styles (light and dark)
js/data.js               Palettes, fonts, layouts, sample issue
js/catalog.js            162 categories x 5 subcategories, NSFW guard, social platforms, sample sponsors
js/render.js             Email-safe newsletter renderer, sponsor block, Markdown and text export
js/integrations.js       AI providers, Kit v4 API, webhook payload
js/appearance.js         App colour presets and custom colours
js/lists.js              Import checks, permission tracking, consent log
js/sponsors.js           Stage 4: sponsor roster and one-per-day calendar
js/auth.js               PBKDF2-SHA-256 login gate
js/app.js                Six-stage workflow UI
icons/                   App icons and The Digital Futurist logo
LICENSE                  Proprietary closed-source license (All Rights Reserved)
```

## Notes

- Uploaded and generated images are embedded in the email. Gmail and some other apps hide embedded images, so swap them for https image links before a real send.
- Body text accepts `**bold**`, `*italic*`, `- ` bullet lines and `[text](https://link)`.
- With Kit, "Use Kit's own unsubscribe link and address tags" inserts `{{ unsubscribe_url }}` and `{{ address }}`, which Kit requires before a broadcast can send.

## License

Proprietary and closed-source software. Copyright (c) 2026 Thomas Cherickal (The Digital Futurist). All rights reserved. See [LICENSE](LICENSE) for full terms.
