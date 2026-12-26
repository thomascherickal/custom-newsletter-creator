/* Custom Newsletter Creator - static data: palettes, fonts, layouts, presets, sample issue */
window.NL = window.NL || {};

/* Each palette ships a light and a dark variant. Keys:
   bg (page), surface (cards), text, muted, accent, accent2 (secondary), border, onAccent (text on accent) */
/* The Digital Futurist logo, hosted so it also works inside sent emails */
NL.DF_LOGO = 'https://thedigitalfuturist.com/assets/digital-futurist-logo.jpg';

NL.palettes = [
  { id: 'midnight-gold', name: 'Midnight Gold',
    light: { bg: '#f5f1e6', surface: '#ffffff', text: '#1a160d', muted: '#6b624d', accent: '#a87a05', accent2: '#1a160d', border: '#e4dcc6', onAccent: '#ffffff' },
    dark:  { bg: '#000000', surface: '#0e0d09', text: '#f2ead5', muted: '#a99f85', accent: '#d4af37', accent2: '#f2ead5', border: '#2a2519', onAccent: '#000000' } },
  { id: 'neon-circuit', name: 'Neon Circuit',
    light: { bg: '#eef6f8', surface: '#ffffff', text: '#0c1a20', muted: '#55707a', accent: '#0b8e96', accent2: '#a3307a', border: '#d3e5ea', onAccent: '#ffffff' },
    dark:  { bg: '#05070a', surface: '#0d1218', text: '#e3f4f6', muted: '#8aa3ad', accent: '#4fd1c5', accent2: '#d16ba5', border: '#1c2832', onAccent: '#031014' } },
  { id: 'ocean-tide', name: 'Ocean Tide',
    light: { bg: '#eaf3fb', surface: '#ffffff', text: '#0b2036', muted: '#4f6b85', accent: '#0a64c2', accent2: '#00897b', border: '#cfe0f1', onAccent: '#ffffff' },
    dark:  { bg: '#06121f', surface: '#0c1d30', text: '#e2eefb', muted: '#89a6c2', accent: '#4ea3ff', accent2: '#3fd3bd', border: '#1a3049', onAccent: '#04111f' } },
  { id: 'forest-canopy', name: 'Forest Canopy',
    light: { bg: '#eef4ec', surface: '#ffffff', text: '#12210f', muted: '#56694f', accent: '#2e7d32', accent2: '#8d6e00', border: '#d6e3d1', onAccent: '#ffffff' },
    dark:  { bg: '#08110a', surface: '#0f1c11', text: '#e4f0e1', muted: '#93ab8c', accent: '#7ccf73', accent2: '#e0c25a', border: '#1f3322', onAccent: '#08140a' } },
  { id: 'sunset-ember', name: 'Sunset Ember',
    light: { bg: '#fbf0ea', surface: '#ffffff', text: '#2a130a', muted: '#7d5a4b', accent: '#d2491d', accent2: '#8e2d5a', border: '#f0d9cd', onAccent: '#ffffff' },
    dark:  { bg: '#140806', surface: '#21100b', text: '#fbe8df', muted: '#c19a8b', accent: '#ff7a45', accent2: '#ff8fb6', border: '#3a1d14', onAccent: '#1a0804' } },
  { id: 'royal-plum', name: 'Royal Plum',
    light: { bg: '#f4effa', surface: '#ffffff', text: '#1e1230', muted: '#675a7d', accent: '#6b3fb5', accent2: '#b5338a', border: '#e3d9f0', onAccent: '#ffffff' },
    dark:  { bg: '#0c0714', surface: '#170f24', text: '#efe6fb', muted: '#a798bd', accent: '#b48cff', accent2: '#ff7ac8', border: '#2c2040', onAccent: '#12081f' } },
  { id: 'rose-quartz', name: 'Rose Quartz',
    light: { bg: '#fcf0f3', surface: '#ffffff', text: '#2b1018', muted: '#7d5662', accent: '#c2185b', accent2: '#6a4c93', border: '#f2d8e0', onAccent: '#ffffff' },
    dark:  { bg: '#13070b', surface: '#200e14', text: '#fbe6ec', muted: '#c398a6', accent: '#ff6f9f', accent2: '#c3a6ff', border: '#3b1c27', onAccent: '#1d070e' } },
  { id: 'graphite', name: 'Graphite Mono',
    light: { bg: '#f2f2f2', surface: '#ffffff', text: '#111111', muted: '#5f5f5f', accent: '#111111', accent2: '#5f5f5f', border: '#dedede', onAccent: '#ffffff' },
    dark:  { bg: '#0a0a0a', surface: '#151515', text: '#eeeeee', muted: '#9a9a9a', accent: '#f2f2f2', accent2: '#b5b5b5', border: '#2a2a2a', onAccent: '#0a0a0a' } },
  { id: 'saffron', name: 'Saffron Sun',
    light: { bg: '#fdf6e3', surface: '#ffffff', text: '#2a1f02', muted: '#7a6a3f', accent: '#b26a00', accent2: '#2f6f4f', border: '#efe3bf', onAccent: '#ffffff' },
    dark:  { bg: '#110d02', surface: '#1d1705', text: '#fbf1d3', muted: '#bfae7c', accent: '#ffb300', accent2: '#7fd4a8', border: '#352b0c', onAccent: '#1a1200' } },
  { id: 'silver-mist', name: 'Silver Mist',
    light: { bg: '#e8e9ec', surface: '#f5f5f7', text: '#1c1e24', muted: '#5d616c', accent: '#3d5a80', accent2: '#8a6400', border: '#d2d4da', onAccent: '#ffffff' },
    dark:  { bg: '#16171b', surface: '#202228', text: '#e6e7ea', muted: '#a3a6b0', accent: '#9fb8d9', accent2: '#d4af37', border: '#30333b', onAccent: '#101216' } },
  { id: 'arctic', name: 'Arctic Ice',
    light: { bg: '#f3f8fb', surface: '#ffffff', text: '#0f1d26', muted: '#5b7180', accent: '#2a7ab0', accent2: '#5c6bc0', border: '#dbe8f0', onAccent: '#ffffff' },
    dark:  { bg: '#0a1016', surface: '#111a22', text: '#e6f1f7', muted: '#93a9b8', accent: '#8fd3ff', accent2: '#a9b4ff', border: '#1f2c38', onAccent: '#071018' } },
  { id: 'paper-party', name: 'Paper Party',
    light: { bg: '#cfeaff', surface: '#ffffff', text: '#21165a', muted: '#51478a', accent: '#c71f62', accent2: '#5b2fd6', border: '#d9d2f2', onAccent: '#ffffff' },
    dark:  { bg: '#1a1147', surface: '#261a63', text: '#f5f0ff', muted: '#bdb2e6', accent: '#ff8fb8', accent2: '#ffd95e', border: '#43358a', onAccent: '#2a0a1c' } },
  { id: 'boardroom', name: 'Boardroom',
    light: { bg: '#f3f5f8', surface: '#ffffff', text: '#12213a', muted: '#4f5d75', accent: '#1d4f91', accent2: '#7a5800', border: '#d3dae4', onAccent: '#ffffff' },
    dark:  { bg: '#0c1626', surface: '#142238', text: '#e8eef7', muted: '#9fb0c8', accent: '#8bb8f0', accent2: '#e0c25a', border: '#263a58', onAccent: '#0a1424' } },
  { id: 'studio-paint', name: 'Studio Paint',
    light: { bg: '#f3e9f2', surface: '#fffafe', text: '#2a1540', muted: '#6d5682', accent: '#b03a12', accent2: '#1c6f66', border: '#e2d0e4', onAccent: '#ffffff' },
    dark:  { bg: '#1d1233', surface: '#281a44', text: '#f7ecff', muted: '#c0aedb', accent: '#ff9166', accent2: '#7fdcc4', border: '#523c78', onAccent: '#22103a' } },
  { id: 'night-grid', name: 'Night Grid',
    light: { bg: '#e6efec', surface: '#f8fcfa', text: '#07201c', muted: '#46635d', accent: '#3b6400', accent2: '#5646c2', border: '#c6d8d2', onAccent: '#ffffff' },
    dark:  { bg: '#05090c', surface: '#0a1216', text: '#d9f7ee', muted: '#86aaa6', accent: '#c3ff3e', accent2: '#a79bff', border: '#21414a', onAccent: '#0a1400' } }
];

/* One-click newsletter looks. Each sets palette, mode, fonts, layout and details together. */
NL.looks = [
  { id: 'light', name: 'Light', theme: { palette: 'silver-mist', mode: 'light', bodyFont: 'georgia', headingFont: 'times' }, layout: 'classic', style: { headingStyle: 'rule', divider: 'line', mastheadStyle: 'plain', radius: 12, buttonStyle: 'filled', headerAlign: 'center', imageShadow: false } },
  { id: 'dark', name: 'Dark', theme: { palette: 'midnight-gold', mode: 'dark', bodyFont: 'georgia', headingFont: 'times' }, layout: 'classic', style: { headingStyle: 'rule', divider: 'line', mastheadStyle: 'plain', radius: 12, buttonStyle: 'filled', headerAlign: 'center', imageShadow: false } },
  { id: 'playful', name: 'Playful', theme: { palette: 'paper-party', mode: 'light', bodyFont: 'trebuchet', headingFont: 'trebuchet' }, layout: 'cards', style: { headingStyle: 'pill', divider: 'dots', mastheadStyle: 'band', radius: 24, buttonStyle: 'filled', headerAlign: 'center', imageShadow: true } },
  { id: 'professional', name: 'Professional', theme: { palette: 'boardroom', mode: 'light', bodyFont: 'helvetica', headingFont: 'helvetica' }, layout: 'digest', style: { headingStyle: 'underline', divider: 'line', mastheadStyle: 'plain', radius: 3, buttonStyle: 'text', headerAlign: 'left', imageShadow: false } },
  { id: 'artistic', name: 'Artistic', theme: { palette: 'studio-paint', mode: 'dark', bodyFont: 'palatino', headingFont: 'palatino' }, layout: 'magazine', style: { headingStyle: 'plain', divider: 'accent', mastheadStyle: 'boxed', radius: 18, buttonStyle: 'outline', headerAlign: 'center', imageShadow: true } },
  { id: 'techno', name: 'Techno', theme: { palette: 'night-grid', mode: 'dark', bodyFont: 'verdana', headingFont: 'mono' }, layout: 'spotlight', style: { headingStyle: 'numbered', divider: 'line', mastheadStyle: 'boxed', radius: 0, buttonStyle: 'outline', headerAlign: 'left', imageShadow: false } }
];

/* Email-safe font stacks (no web fonts needed in inboxes) */
NL.fonts = [
  { id: 'georgia', name: 'Georgia (serif)', stack: "Georgia, 'Times New Roman', Times, serif" },
  { id: 'times', name: 'Times New Roman', stack: "'Times New Roman', Times, serif" },
  { id: 'helvetica', name: 'Helvetica / Arial', stack: "'Helvetica Neue', Helvetica, Arial, sans-serif" },
  { id: 'system', name: 'System UI', stack: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif" },
  { id: 'verdana', name: 'Verdana', stack: "Verdana, Geneva, Tahoma, sans-serif" },
  { id: 'trebuchet', name: 'Trebuchet MS', stack: "'Trebuchet MS', Tahoma, Arial, sans-serif" },
  { id: 'palatino', name: 'Palatino', stack: "'Palatino Linotype', Palatino, 'Book Antiqua', Georgia, serif" },
  { id: 'mono', name: 'Courier New', stack: "'Courier New', Courier, monospace" }
];

NL.layouts = [
  { id: 'classic', name: 'Classic', desc: 'Single column, topic headings with a rule, images full width.' },
  { id: 'magazine', name: 'Magazine', desc: 'Lead feature on top, the other topics in two columns.' },
  { id: 'cards', name: 'Cards', desc: 'Every section sits on its own rounded card.' },
  { id: 'digest', name: 'Digest', desc: 'Compact, scannable list. Small thumbnails, no big images.' },
  { id: 'spotlight', name: 'Spotlight', desc: 'Bold coloured masthead, image beside each section.' },
  { id: 'letter', name: 'Personal Letter', desc: 'Narrow, prose-first, feels like a note from a friend.' }
];

NL.deliveryMethods = [
  { id: 'kit', name: 'Kit (ConvertKit)', desc: 'Push subscribers and create a broadcast draft or scheduled send through the Kit v4 API.' },
  { id: 'ai', name: 'Your AI tool or agent', desc: 'Hand the finished issue to Claude, ChatGPT, Gemini or a local model with a ready-made brief.' },
  { id: 'webhook', name: 'Webhook / automation', desc: 'POST the issue as JSON to Zapier, Make, n8n or your own endpoint.' },
  { id: 'export', name: 'Export for any platform', desc: 'Download email-ready HTML for Mailchimp, Beehiiv, Substack, Brevo and others.' },
  { id: 'mailapp', name: 'Your email app', desc: 'Open your mail client with the list in BCC. Good for small, personal lists.' }
];

/* NL.topicPresets is built from NL.categories in catalog.js */

NL.sectionTemplates = [
  { title: 'Top story', body: 'The one thing readers should know this week, in two or three sentences.' },
  { title: 'Why it matters', body: 'Explain the impact on your readers in plain language.' },
  { title: 'Quick hits', body: '- First short item\n- Second short item\n- Third short item' },
  { title: 'Deep dive', body: 'A longer explanation with context, examples and what happens next.' },
  { title: 'Tool of the week', body: 'Name the tool, what it does and who it is for.' },
  { title: 'By the numbers', body: '**42%** - what this number means\n**3x** - what this number means' },
  { title: 'Quote of the week', body: '"A short quote goes here." - Who said it' },
  { title: 'What to watch', body: 'Upcoming dates, launches or decisions worth tracking.' },
  { title: 'Reader question', body: 'Answer one question a reader sent in.' },
  { title: 'Further reading', body: '- [Link title](https://example.com)\n- [Link title](https://example.com)' },
  { title: 'Tip', body: 'One practical tip readers can use today.' },
  { title: 'Event', body: 'What, when, where and how to join.' }
];

NL.aiProviders = [
  { id: 'manual', name: 'Any AI tool (copy prompt, paste reply)', base: '', model: '', key: false, cost: 'free' },
  { id: 'chrome', name: 'Chrome built-in AI (runs on your computer)', base: '', model: '', key: false, cost: 'free' },
  { id: 'anthropic', name: 'Anthropic API (Claude)', base: 'https://api.anthropic.com/v1', model: 'claude-sonnet-5-5', key: true, cost: 'billed' },
  { id: 'openai', name: 'OpenAI API', base: 'https://api.openai.com/v1', model: 'gpt-4o-mini', key: true, cost: 'billed' },
  { id: 'openrouter', name: 'OpenRouter', base: 'https://openrouter.ai/api/v1', model: 'openrouter/auto', key: true, cost: 'billed' },
  { id: 'gemini', name: 'Google Gemini API', base: 'https://generativelanguage.googleapis.com/v1beta', model: 'gemini-2.5-flash', key: true, cost: 'billed' },
  { id: 'ollama', name: 'Ollama (local)', base: 'http://localhost:11434/v1', model: 'llama3.1', key: false, cost: 'free' },
  { id: 'lmstudio', name: 'LM Studio (local)', base: 'http://localhost:1234/v1', model: 'local-model', key: false, cost: 'free' },
  { id: 'custom', name: 'Custom OpenAI-compatible endpoint', base: 'https://', model: '', key: true, cost: 'billed' }
];

NL.aiCost = {
  free: 'Free. Nothing is billed by this app or by the model.',
  billed: 'This provider may bill your own account. Some offer a free tier. The app itself never charges.'
};

NL.ui = NL.ui || {};
NL.slug = s => String(s || 'newsletter').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'newsletter';

NL.uid = function () { return Math.random().toString(36).slice(2, 9); };

/* The calendar date on the user's own clock, as YYYY-MM-DD. toISOString() gives the UTC date, which is
   a day behind in India before 05:30 and a day off for anyone far from UTC, so it is never used for dates. */
NL.localDate = function (d) {
  d = d || new Date();
  const pad = n => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
};

/* Sample issue so the app opens mid-use. Evergreen how-to content, not news. */
NL.sampleState = function () {
  const u = NL.uid;
  const today = NL.localDate();
  return {
    version: 1,
    stage: 1,
    meta: {
      name: 'The Singularity Point',
      tagline: 'Practical AI, one coffee-length read at a time',
      author: 'Thomas Cherickal, The Digital Futurist',
      issue: 1,
      date: today,
      intro: 'Welcome to this week\'s issue. We picked three habits that save real time, one tool worth trying and a short reading list. Reply to this email and tell us what you want covered next.',
      subject: 'Three habits that save an hour a week',
      preheader: 'Plus one tool worth trying and a short reading list',
      fromName: 'The Singularity Point',
      fromEmail: '',
      footer: 'You are receiving this because you subscribed to The Singularity Point.',
      address: '',
      unsubscribeUrl: 'https://example.com/unsubscribe',
      webUrl: '',
      subscribeUrl: 'https://thomascherickal.kit.com',
      greetingOn: true,
      greeting: 'Hi',
      signoff: 'Until next time,',
      signature: 'Thomas'
    },
    logo: { src: NL.DF_LOGO, alt: 'The Digital Futurist logo', credit: '' },
    cta: { on: true, onlyWithoutSponsor: true, position: 'bottom', title: 'Sponsorships welcome', body: 'Building an AI product? Put it in front of readers who ship with AI every week. Reply to this email to book a sponsored link.', label: 'Become a sponsor', url: 'https://thedigitalfuturist.com' },
    social: NL.sampleSocial(),
    topics: [
      { id: u(), title: 'Artificial Intelligence', include: true, intro: 'Small changes in how you prompt make a big difference.',
        image: null, subs: [
          { id: u(), include: true, title: 'Give the model a role and a reader', body: 'Tell the assistant who it is writing as and who will read the result. "You are a support lead writing to a first-time customer" beats "write a reply" every time.', link: '', linkLabel: '', image: null },
          { id: u(), include: true, title: 'Show one good example', body: 'Paste a short sample of the tone or format you want. One concrete example removes more guesswork than a paragraph of instructions.', link: '', linkLabel: '', image: null },
          { id: u(), include: true, title: 'Ask for a checklist first', body: 'For anything long, ask for an outline or checklist, correct it, then ask for the full draft. You fix direction early, when it is cheap.', link: '', linkLabel: '', image: null }
        ] },
      { id: u(), title: 'Productivity', include: true, intro: 'Habits our readers say actually stuck.',
        image: null, subs: [
          { id: u(), include: true, title: 'Tool of the week: a plain text inbox', body: 'Keep one text file called **inbox.txt**. Every stray idea goes there first, and you sort it once a day. It is boring, and it works.', link: '', linkLabel: '', image: null },
          { id: u(), include: true, title: 'Quick hits', body: '- Batch email into two short windows a day\n- Put your phone in another room for the first hour of deep work\n- End each day by writing tomorrow\'s first task', link: '', linkLabel: '', image: null }
        ] },
      { id: u(), title: 'Books', include: true, intro: '',
        image: null, subs: [
          { id: u(), include: true, title: 'Further reading', body: '- Deep Work by Cal Newport\n- Atomic Habits by James Clear\n- The Pragmatic Programmer by David Thomas and Andrew Hunt', link: '', linkLabel: '', image: null }
        ] }
    ],
    theme: { palette: 'midnight-gold', mode: 'dark', bodyFont: 'georgia', headingFont: 'times' },
    hero: null,
    layout: 'classic',
    style: { baseSize: 16, width: 640, radius: 12, spacing: 28, accentOverride: '', showImages: true, showToc: true, showMeta: true, headerAlign: 'center', buttonStyle: 'filled', logoSize: 96, logoPlace: 'above', showReadTime: true,
      headingStyle: 'rule', divider: 'line', mastheadStyle: 'plain', lineHeight: 1.6, socialStyle: 'pills', footerAlign: 'center',
      bgOverride: '', surfaceOverride: '', textOverride: '', forwardLine: true, showSignoff: true, imageShadow: false },
    sponsors: NL.sampleSponsors(),
    sponsorCfg: { placement: 'middle', look: 'card', label: 'Today\'s sponsor', disclose: true, showSocial: true, showLinks: true },
    suppress: [],
    delivery: { method: 'kit', frequency: 'weekly', sendAt: '', consent: false, utm: { on: false, source: 'newsletter', medium: 'email', campaign: '' } },
    subscribers: [
      { email: 'reader.one@example.com', first_name: 'Asha', consent: 'confirmed', source: 'Website signup form', consentDate: today },
      { email: 'reader.two@example.com', first_name: 'Ben', consent: 'confirmed', source: 'Website signup form', consentDate: today },
      { email: 'reader.three@example.com', first_name: '', consent: 'unknown', source: 'Business card', consentDate: '' }
    ],
    kit: { apiKey: '', remember: false, proxy: '', templateId: '', isPublic: false, sendAt: '', tagIds: '', liquid: true },
    ai: { provider: 'manual', base: '', model: '', apiKey: '', remember: false },
    webhook: { url: '' },
    history: []
  };
};
