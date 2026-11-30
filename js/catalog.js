/* Custom Newsletter Creator - topic categories (each with 5 subcategories),
   social platforms and starter text. Picking a category auto-populates its 5 sections. */
window.NL = window.NL || {};

/* "Category|Sub 1;Sub 2;Sub 3;Sub 4;Sub 5". The first 30 match the original presets; the rest are new. */
NL.categoryData = [
  'Artificial Intelligence|Model releases;Research highlights;AI tools to try;Prompting tips;Ethics and policy',
  'Technology|Big tech moves;Gadgets and hardware;Software updates;Security alerts;Tech explained',
  'Startups|Funding rounds;Founder stories;Product launches;Growth tactics;Lessons learned',
  'Personal Finance|Budgeting;Saving and investing;Taxes;Debt management;Money tip of the week',
  'Markets|Market recap;Stocks to watch;Economic data;Sector spotlight;What to watch next week',
  'Health & Fitness|Workout of the week;Nutrition;Sleep and recovery;Health research;Healthy habit',
  'Science|Discoveries;Space and physics;Biology and medicine;Earth and environment;Science explained',
  'Climate|Climate news;Policy and agreements;Clean technology;Adaptation stories;What you can do',
  'Education|Learning research;Teaching tips;EdTech tools;Courses and resources;Student spotlight',
  'Careers|Job market;Interview tips;Skills in demand;Remote work;Career story',
  'Productivity|Habits and routines;Tools and apps;Focus and deep work;Time management;Workflow of the week',
  'Design|Design inspiration;UX insights;Typography and colour;Design tools;Case study',
  'Marketing|Campaign spotlight;SEO and content;Social media;Email marketing;Marketing metrics',
  'Travel|Destination spotlight;Travel deals;Packing and gear;Local culture;Travel tip',
  'Food & Recipes|Recipe of the week;Seasonal ingredients;Kitchen techniques;Restaurant picks;Food story',
  'Books|New releases;Book review;Author interview;Reading list;Quote of the week',
  'Music|New releases;Artist spotlight;Concerts and tours;Playlist;Music history',
  'Film & TV|New releases;Reviews;Streaming picks;Behind the scenes;Awards and festivals',
  'Gaming|New releases;Reviews;Esports;Industry news;Hidden gems',
  'Sports|Match results;Player spotlight;Transfers and trades;Upcoming fixtures;Stat of the week',
  'Parenting|Child development;Activities for kids;School and learning;Family health;Parenting tip',
  'Faith & Community|Reflection of the week;Community news;Upcoming gatherings;Service opportunities;Prayer and gratitude',
  'Local News|Top local stories;Civic updates;Local business;Events this week;Neighbourhood spotlight',
  'Events|Featured event;This week;Workshops and meetups;Recap;Save the date',
  'Programming|Language updates;Libraries and frameworks;Code tips;Open source spotlight;Tutorial of the week',
  'Cybersecurity|Threat alerts;Breaches and incidents;Security tools;Best practices;Vulnerability spotlight',
  'Space|Missions and launches;Astronomy;Space industry;Night sky guide;Space science explained',
  'Photography|Photo of the week;Technique;Gear;Editing tips;Photographer spotlight',
  'Gardening|Seasonal tasks;Plant spotlight;Pest and disease help;Garden design;Harvest tips',
  'Pets|Pet care;Training tips;Pet health;Adoption spotlight;Products for pets',
  /* ---- new categories ---- */
  'Real Estate|Market trends;Buying tips;Renting and leasing;Property investment;Home financing',
  'Automotive|New models;Electric vehicles;Car care;Road safety;Motorsport',
  'Fashion & Beauty|Trends;Style tips;Skincare;Sustainable fashion;Brand spotlight',
  'Home & Interior|Decor ideas;Small spaces;DIY projects;Smart home;Organising tips',
  'Mental Wellbeing|Stress management;Mindfulness practice;Relationships;Work-life balance;Support resources',
  'Nonprofits & Volunteering|Cause spotlight;Volunteer opportunities;Impact stories;Fundraising;Donor thanks',
  'Law & Policy|New laws;Court decisions;Policy debates;Know your rights;Compliance updates',
  'Agriculture|Crop and weather outlook;Farm technology;Market prices;Sustainable farming;Farmer story',
  'Energy|Energy markets;Renewables;Grid and storage;Energy saving;Policy and regulation',
  'Crypto & Web3|Market moves;Protocol updates;Regulation;Security and scams;Explainer',
  'Data Science|Techniques;Tools and libraries;Datasets;Visualisation;Case study',
  'Cloud & DevOps|Platform updates;Infrastructure as code;Observability;Cost optimisation;Incident lessons',
  'Quantum Computing|Hardware milestones;Algorithms;Industry news;Learning resources;Quantum explained',
  'Local AI|Model releases;Hardware and setups;Tools and runtimes;Benchmarks;How-to guide',
  'History & Culture|On this day;Heritage spotlight;Cultural events;Myths and stories;Museum picks',
  'Arts & Crafts|Project of the week;Techniques;Materials and supplies;Artist spotlight;Exhibitions',
  'Outdoors & Adventure|Trail of the week;Gear review;Safety tips;Camping;Wildlife',
  'Language Learning|Word of the week;Grammar tip;Learning methods;Culture note;Resources'
];

NL.categories = NL.categoryData.map(line => {
  const [name, subs] = line.split('|');
  return { name, subs: subs.split(';') };
});
NL.topicPresets = NL.categories.map(c => c.name);
NL.categoryOf = name => NL.categories.find(c => c.name.toLowerCase() === String(name || '').toLowerCase());

/* Starter text by position, so every auto-populated section reads as a clear prompt to replace */
NL.starterBody = function (sub, i) {
  const s = sub.toLowerCase();
  return [
    'Lead with the biggest ' + s + ' story this week: what happened, who it affects and what readers should do next.',
    'Explain one ' + s + ' idea in plain language, with a concrete example readers will recognise.',
    '- One quick ' + s + ' update\n- Another short update\n- A third short update',
    'Recommend one ' + s + ' resource, tool or read, and say who it is for.',
    'Close with one practical ' + s + ' tip readers can use today.'
  ][i % 5];
};
NL.starterSubs = function (name) {
  const c = NL.categoryOf(name);
  if (!c) return [];
  return c.subs.map((t, i) => ({ id: NL.uid(), include: true, title: t, body: NL.starterBody(t, i), starter: true, link: '', linkLabel: '', image: null }));
};

/* Social platforms for footers and sponsors. url is a pattern the user completes. */
NL.socialPlatforms = [
  ['Website', 'https://'], ['LinkedIn', 'https://www.linkedin.com/in/'], ['X', 'https://x.com/'], ['Mastodon', 'https://mastodon.social/@'],
  ['Bluesky', 'https://bsky.app/profile/'], ['Threads', 'https://www.threads.net/@'], ['Instagram', 'https://www.instagram.com/'],
  ['Facebook', 'https://www.facebook.com/'], ['YouTube', 'https://www.youtube.com/@'], ['TikTok', 'https://www.tiktok.com/@'],
  ['GitHub', 'https://github.com/'], ['Dev.to', 'https://dev.to/'], ['Medium', 'https://medium.com/@'], ['HackerNoon', 'https://hackernoon.com/u/'],
  ['Hashnode', 'https://hashnode.com/@'], ['Substack', 'https://'], ['Patreon', 'https://patreon.com/'], ['Topmate', 'https://topmate.io/'],
  ['Gumroad', 'https://'], ['Reddit', 'https://reddit.com/user/'], ['Pinterest', 'https://www.pinterest.com/'], ['Discord', 'https://discord.gg/'],
  ['Telegram', 'https://t.me/'], ['WhatsApp channel', 'https://whatsapp.com/channel/'], ['Twitch', 'https://www.twitch.tv/'],
  ['Spotify', 'https://open.spotify.com/'], ['Kaggle', 'https://www.kaggle.com/'], ['Quora', 'https://'], ['RSS feed', 'https://'], ['Newsletter', 'https://']
].map(([name, url]) => ({ name, url }));

/* Thomas Cherickal's public profiles, as listed on thedigitalfuturist.com (sample newsletter footer) */
NL.sampleSocial = function () {
  return [
    ['thomascherickal.com', 'https://thomascherickal.com'], ['The Digital Futurist', 'https://thedigitalfuturist.com'],
    ['LinkedIn', 'https://linkedin.com/in/thomascherickal'], ['X', 'https://x.com/thomazcherickal'],
    ['Mastodon', 'https://mastodon.social/@thomascherickalonline'], ['Bluesky', 'https://bsky.app/profile/thomascherickal.bsky.social'],
    ['GitHub', 'https://github.com/thomascherickal'], ['Dev.to', 'https://dev.to/thomascherickal'],
    ['Medium', 'https://thomascherickal.medium.com'], ['HackerNoon', 'https://hackernoon.com/u/thomascherickal'],
    ['Hashnode', 'https://thomascherickal.hashnode.dev'], ['Substack', 'https://thesingularitypoint.substack.com'],
    ['Patreon', 'https://patreon.com/thomascherickal'], ['Topmate', 'https://topmate.io/thomascherickal'],
    ['Gumroad', 'https://thomascherickal.gumroad.com'], ['Telegram', 'https://t.me/thomascherickal'],
    ['Newsletter', 'https://thomascherickal.kit.com']
  ].map(([label, url]) => ({ label, url }));
};

/* Two clearly fictional sample sponsors so the sponsor stage opens mid-use */
NL.sampleSponsors = function () {
  const d0 = new Date(), d1 = new Date(Date.now() + 864e5);
  const iso = d => d.toISOString().slice(0, 10);
  return [
    { id: NL.uid(), name: 'Northwind Notes', tagline: 'Meeting notes that write themselves', logo: null, productName: 'Northwind Notes for Teams',
      productImage: null, content: 'Northwind Notes records your calls, writes a clean summary and turns action items into tasks in the tools you already use. Teams save the half hour after every meeting.',
      ctaLabel: 'Try it free for 14 days', ctaUrl: 'https://example.com/northwind', links: [{ label: 'Pricing', url: 'https://example.com/northwind/pricing' }],
      social: [{ label: 'LinkedIn', url: 'https://www.linkedin.com/company/example' }, { label: 'X', url: 'https://x.com/example' }],
      dates: [iso(d0)], sample: true },
    { id: NL.uid(), name: 'Larkspur Labs', tagline: 'Private AI that runs on your own hardware', logo: null, productName: 'Larkspur Box',
      productImage: null, content: 'A quiet desktop box that runs open models locally, so your documents never leave the office. Set up in an afternoon.',
      ctaLabel: 'See how it works', ctaUrl: 'https://example.com/larkspur', links: [], social: [{ label: 'YouTube', url: 'https://www.youtube.com/@example' }],
      dates: [iso(d1)], sample: true }
  ];
};
