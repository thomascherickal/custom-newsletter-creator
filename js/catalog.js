/* Custom Newsletter Creator - 500 topics in 25 categories (each topic with 5 sections),
   social platforms and starter text. Picking a topic auto-populates its 5 sections. */
window.NL = window.NL || {};

/* Topics that keep their own 5 sections, exactly as they were before the 500-topic catalogue,
   so saved drafts and "Add its 5 standard sections" still match. "Topic|Sub 1;Sub 2;Sub 3;Sub 4;Sub 5" */
NL.topicOverrides = [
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
  /* ---- more topics ---- */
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
  'Language Learning|Word of the week;Grammar tip;Learning methods;Culture note;Resources',
  /* ---- 50 cutting-edge developer & techie topics ---- */
  'Generative AI|Foundation models;Prompt engineering;Diffusion & image gen;Eval & benchmarks;Production patterns',
  'AI Agents & Agentic Workflows|Tool calling & MCP;Multi-agent systems;Memory & planning;Agent frameworks;Real-world demos',
  'LLM Engineering & Fine-Tuning|LoRA & QLoRA;Synthetic datasets;Quantization;Inference speedups;Alignment & RLHF',
  'RAG & Vector Databases|Chunking strategies;Hybrid search;Embedding models;Vector index tuning;Evaluation metrics',
  'AI Coding Assistants|IDE copilots;Autonomous coding agents;Code review bots;Context management;Developer workflows',
  'Multimodal AI & Vision|Vision-language models;OCR & document AI;Object detection;Video understanding;Edge vision',
  'Voice & Audio AI|Speech-to-text;Neural TTS & cloning;Realtime voice agents;Audio generation;Latency tuning',
  'AI Video & 3D Generation|Text-to-video;Consistent characters;Gaussian splatting;3D mesh generation;Creative pipelines',
  'AI Safety & Alignment|Red-teaming;Interpretability;Guardrails & evals;Watermarking;Governance & policy',
  'MLOps & Model Serving|vLLM & TensorRT;GPU orchestration;Model registries;Monitoring & drift;Cost optimization',
  'Edge AI & TinyML|On-device models;ONNX & CoreML;Microcontroller ML;Pruning & distillation;Hardware accelerators',
  'VR & Spatial Computing|Headset hardware;Spatial UI design;WebXR & OpenXR;Haptics & tracking;Immersive apps',
  'Augmented Reality (AR)|ARKit & ARCore;Smart glasses;SLAM & occlusion;Location-based AR;Industrial AR',
  'Blockchain & Smart Contracts|Solidity & EVM;Layer 2 rollups;Auditing & exploits;Account abstraction;Cross-chain bridges',
  'Zero-Knowledge Proofs|ZK-SNARKs & STARKs;zkVMs & circuits;Privacy protocols;Verifiable compute;Developer tooling',
  'DeFi & Tokenomics|Protocol mechanics;Liquidity & AMMs;Stablecoin design;Governance models;Risk & security',
  'Python|Language & PEPs;FastAPI & async;Type checking & Ruff;Packaging & uv;Performance & C-exts',
  'Julia & Scientific Computing|Multiple dispatch;SciML & DiffEq;GPU arrays;Package ecosystem;Benchmarks vs Python',
  'Golang (Go)|Concurrency & goroutines;Standard library;gRPC & microservices;Profiling & pprof;Go releases',
  'C Programming|Memory & pointers;C23 standard;Build systems & CMake;POSIX & systems;Static analysis',
  'C++ & Modern Systems|C++23 & C++26;Templates & concepts;Lock-free concurrency;Sanitizers & tooling;Game & engine dev',
  'Java & JVM Ecosystem|JDK releases;Virtual threads;Spring Boot;GraalVM native;JVM performance',
  'Kotlin & Multiplatform|Coroutines & Flow;Compose Multiplatform;Ktor backends;Android Jetpack;Kotlin DSLs',
  'Swift & Apple Platforms|Swift 6 concurrency;SwiftUI patterns;visionOS & spatial;SwiftData & Macros;App Store tips',
  'Dart|Sound null safety;Isolates & async;Dart 3 patterns;FFI & native;CLI & server Dart',
  'Flutter|Widget architecture;State management;Custom painters & Impeller;Animations;Cross-platform shipping',
  '.NET & ASP.NET Core|Minimal APIs;Native AOT;Blazor & MAUI;Entity Framework;Performance & Span',
  'C#|Modern C# features;LINQ & pattern matching;Async & channels;Source generators;Testing with xUnit',
  'SQL & Relational Databases|Query optimization;Postgres internals;Indexing & locks;Schema migrations;Window functions',
  'NoSQL & Distributed Databases|Document & KV stores;Consensus & Raft;Sharding & partitioning;Time-series DBs;Caching with Redis',
  'Rust & Memory Safety|Ownership & lifetimes;Tokio async;Unsafe & FFI;Cargo ecosystem;Systems case studies',
  'TypeScript & Modern JS|Type-level tricks;Runtime benchmarks;Bun & Deno;ESM & bundlers;Clean patterns',
  'WebAssembly (Wasm)|WASI & components;Rust/C++ to Wasm;Browser runtimes;Edge Wasm;Performance wins',
  'React & Next.js|Server Components;State & hooks;App Router patterns;Rendering & caching;UI libraries',
  'Svelte & SolidJS|Fine-grained reactivity;Svelte 5 runes;SolidStart;Bundle size wins;Migration stories',
  'APIs, GraphQL & gRPC|Schema design;REST vs GraphQL;Protobuf & gRPC;Rate limiting;API security',
  'Microservices & Event-Driven|Kafka & NATS;Saga patterns;Idempotency;Distributed tracing;Service meshes',
  'Kubernetes & Containers|Cluster operations;Helm & GitOps;eBPF networking;Pod security;Cost tuning',
  'Linux & Kernel Hacking|eBPF & XDP;Kernel modules;Systemd & namespaces;Perf & flamegraphs;Distro news',
  'Compilers & Language Design|LLVM & MLIR;Parsers & ASTs;Type inference;JIT compilation;Toy languages',
  'Graphics, Shaders & WebGPU|WGSL & GLSL;Ray tracing;Compute shaders;Three.js & Babylon;Rendering math',
  'Game Dev (Unity & Unreal)|Engine updates;ECS & architecture;Procedural worlds;Shader tricks;Indie postmortems',
  'Robotics & ROS 2|Sim-to-real & MuJoCo;Motion planning;SLAM & navigation;Actuators & sensors;Humanoid demos',
  'Embedded Systems & IoT|ESP32 & RP2040;RTOS & Zephyr;BLE & Matter;PCB design;Low-power tips',
  'RISC-V & Silicon Design|Open ISA extensions;Verilog & Chisel;FPGA prototyping;Chiplet trends;SoC teardowns',
  'Bioinformatics & CompBio|Protein folding AI;Genomic pipelines;Single-cell analysis;Molecular docking;Open datasets',
  'DevSecOps & AppSec|Supply chain security;SBOMs & signing;Secret scanning;Zero-trust CI;OWASP top risks',
  'Testing, QA & Chaos Engineering|Playwright & E2E;Property-based tests;Fault injection;Load testing;Flaky test fixes',
  'Low-Code & Developer Tools|Terminal & Neovim;CLI productivity;Workflow automation;Internal dev portals;Dotfiles',
  'Open Source & Maintainers|Trending repos;Licensing & governance;Funding OSS;Release notes;First-time PRs',
  /* ---- 14 feeds, research labs & academic topics ---- */
  'YouTube Feeds & Channels|Breakout videos;Creator deep dives;Channel picks;Tutorials worth watching;Podcast clips',
  'Reddit Communities & Threads|Top discussions;AMA highlights;Niche subreddits;Viral explainers;Community debates',
  'X (Twitter) Threads & Voices|Viral threads;Founder & builder takes;Breaking announcements;Curated lists;Visual explainers',
  'Quora Top Answers & Q&A|Most-viewed answers;Expert breakdowns;Unexpected questions;Career & life advice;Debunked myths',
  'Hacker News Frontpage|Top Show HN;Ask HN debates;Engineering postmortems;Startup launches;Classic essays',
  'HackerNoon Tech Stories|Top stories;Software architecture;AI & Web3 opinions;Developer memoirs;Tech tutorials',
  'Flipboard Curated Magazines|Trending stories;Editor picks;Visual journalism;Topic magazines;Weekend longreads',
  'Google Research|DeepMind & Gemini papers;Systems & ML;Open-source releases;Applied science;Blog highlights',
  'Microsoft Research|Foundation models;Developer productivity;HCI & accessibility;Systems & cloud;AI for science',
  'IBM Research|Quantum milestones;Enterprise AI;Materials & chips;Open-source models;Lab breakthroughs',
  'Scientific Breakthroughs|Peer-reviewed papers;Physics & chemistry;Medicine & biotech;Nobel-track work;Replication notes',
  'Industry Research & Whitepapers|State-of-industry reports;Enterprise benchmarks;Analyst briefings;Market forecasts;Case studies',
  'Mathematics|Number theory & primes;Proofs & puzzles;Applied math & stats;Topology & geometry;Math history',
  'Computer Science|Algorithms & complexity;Distributed systems;Cryptography;Formal verification;Classic papers',
  /* ---- 50 popular, creative, strictly SFW internet topics ---- */
  'Viral Internet Culture & Memes|Format of the week;Wholesome trends;Internet lore;Creator crossovers;Platform shifts',
  'Creator Economy & Influencers|Monetization plays;Algorithm shifts;Brand deals;Platform tools;Creator spotlights',
  'Podcasts & Audio Storytelling|Episode of the week;New series;True-story audio;Host interviews;Listening lists',
  'Anime & Manga|Seasonal anime;Manga chapters;Studio spotlight;Classic recommendations;Soundtracks',
  'Comics & Graphic Novels|Indie comics;New issues;Artist spotlight;Adaptation news;Collected editions',
  'Board Games & Tabletop RPGs|Game of the week;Kickstarter picks;D&D & TTRPG tips;Solo board games;Design notes',
  'True Crime & Mysteries|Case deep dive;Cold cases;Forensic breakthroughs;Documentary picks;Unsolved puzzles',
  'Comedy & Satire|Stand-up specials;Satirical headlines;Sketch picks;Comedian spotlight;Funny clips',
  'Celebrity & Pop Culture|Top stories;Red carpet & style;Awards buzz;Throwback moments;Pop culture essays',
  'K-Pop & Global Music|Comebacks & MVs;Chart milestones;Tour dates;Global indie;Choreography spotlight',
  'Streaming & YouTube Trends|Watchlist picks;Viral documentaries;Algorithm gems;Creator collabs;Trailer reactions',
  'Esports & Competitive Gaming|Tournament recaps;Roster moves;Meta shifts;Pro setups;Upcoming majors',
  'Longevity & Biohacking|Healthspan science;Sleep & circadian;Biomarker tracking;Sauna & cold plunge;Habit experiments',
  'Nutrition & Superfoods|Evidence-based eating;Protein & macros;Gut health;Meal prep ideas;Label decoding',
  'Running, Cycling & Endurance|Training plans;Race recaps;Shoe & bike gear;Recovery science;Route spotlight',
  'Yoga, Pilates & Mobility|Pose of the week;Desk mobility;Breathwork;Studio trends;Beginner flows',
  'Coffee, Tea & Craft Drinks|Brewing methods;Bean & leaf origins;Zero-proof mocktails;Cafe spotlight;Gear reviews',
  'Baking & Pastry|Bake of the week;Sourdough tips;Ingredient science;Sweet treats;Baker spotlight',
  'Street Food & World Cuisine|Dish spotlight;Regional traditions;Night market finds;Spice guide;Home-cook versions',
  'Minimalism & Decluttering|30-day challenges;Capsule wardrobes;Digital declutter;Intentional living;Reader wins',
  'Tiny Homes & Van Life|Build tours;Solar & off-grid;Route planning;Space-saving hacks;Cost breakdowns',
  'Solo Travel & Digital Nomads|Visa updates;Safe cities;Coworking spots;Packing light;Solo stories',
  'Budget Travel & Points Hacking|Award sweet spots;Mistake fares;Credit card perks;Hostel & stay picks;City on a budget',
  'National Parks & Wildlife|Park spotlight;Conservation wins;Wildlife sightings;Seasonal permits;Photography spots',
  'Astronomy & Stargazing|Planet & meteor watch;Telescope tips;Astrophotography;Deep-sky objects;Observatory news',
  'Archaeology & Ancient Civilizations|Recent digs;Lost cities;Artifact stories;Ancient tech;Museum exhibitions',
  'Philosophy & Stoicism|Thought of the week;Stoic practices;Ethics dilemmas;Modern thinkers;Recommended essays',
  'Psychology & Human Behavior|Cognitive biases;Habit science;Decision making;Social dynamics;Research summaries',
  'Creative Writing & Storytelling|Writing prompts;Plot & character;Editing craft;Publishing paths;Short fiction picks',
  'Poetry & Literature|Poem of the week;Literary journals;Classic revisits;Writing craft;Translation spotlight',
  'Architecture & Urban Design|Iconic buildings;Walkable cities;Adaptive reuse;Sustainable materials;Transit wins',
  'Street Art & Illustration|Mural spotlight;Illustrator profiles;Procreate & ink;Zines & prints;Public art news',
  'Woodworking & Maker Culture|Weekend builds;Joinery tips;Shop tools;Jigs & fixtures;Maker showcase',
  '3D Printing & Cosplay|Printer & filament news;STL picks;Prop finishing;Armor & foam;Paint techniques',
  'Watches, EDC & Collectibles|Release spotlight;Everyday carry;Vintage finds;Maintenance tips;Collector stories',
  'Sneakers & Streetwear|Drop calendar;Collab reviews;Sizing & care;Archive pieces;Brand history',
  'Thrifting & Vintage Finds|Estate sale tips;Authenticating vintage;Upcycling ideas;Thrift flips;Marketplaces',
  'Zero-Waste & Eco Living|Plastic swaps;Composting;Repair cafes;Eco brands;Low-waste wins',
  'Side Hustles & Solopreneurship|Micro-SaaS ideas;First-dollar stories;Pricing experiments;Automation;Time-boxed builds',
  'Freelancing & Consulting|Client acquisition;Proposal templates;Retainer pricing;Scope control;Tax & invoicing',
  'E-Commerce & Dropshipping|Storefront UX;Product sourcing;Conversion tweaks;Retention emails;Ad creative',
  'Investing & ETFs|Index fund basics;Dividend strategies;Asset allocation;Fee comparisons;Long-term mindset',
  'FIRE & Early Retirement|Savings rate math;Withdrawal strategies;Coast FIRE;Geo-arbitrage;Community stories',
  'Leadership & Management|1-on-1 frameworks;Feedback culture;Hiring signals;Async teams;Executive reads',
  'Public Speaking & Communication|Story structure;Slide design;Stage presence;Handling Q&A;Voice & pacing',
  'Dating, Marriage & Relationships|Communication habits;Date ideas;Conflict repair;Long-distance tips;Healthy boundaries',
  'Weddings & Event Planning|Venue & budget tips;Timeline checklists;Vendor questions;Decor themes;Guest experience',
  'Chess & Strategy Puzzles|Tactic of the week;Opening ideas;Endgame study;Tournament recap;Word & logic games',
  'Trivia, Fun Facts & Curiosities|Five weird facts;Origin stories;Science oddities;History twists;Quiz of the week',
  'Good News & Uplifting Stories|Medical & eco wins;Community kindness;Youth innovators;Animal rescues;Progress metrics'
];

/* 25 categories x 20 topics = 500. "Category|5 section titles for its topics|20 topics".
   Every topic gets its category's 5 sections unless it has its own in NL.topicOverrides. */
NL.topicGroupData = [
  'AI & Machine Learning|Model and tool releases;Research highlights;Hands-on guide;Use case spotlight;Risks and responsible use|Artificial Intelligence;Local AI;Generative AI;AI Agents & Agentic Workflows;LLM Engineering & Fine-Tuning;RAG & Vector Databases;AI Coding Assistants;Multimodal AI & Vision;Voice & Audio AI;AI Video & 3D Generation;AI Safety & Alignment;MLOps & Model Serving;Edge AI & TinyML;Data Science;Machine Learning;Deep Learning;Large Language Models;Open-Source AI Models;AI for Business;Prompt Engineering',
  'Programming Languages|Language updates;Libraries and frameworks;Code tip of the week;Open source spotlight;Learning resources|Programming;Python;Julia & Scientific Computing;Golang (Go);C Programming;C++ & Modern Systems;Java & JVM Ecosystem;Kotlin & Multiplatform;Swift & Apple Platforms;Dart;.NET & ASP.NET Core;C#;Rust & Memory Safety;TypeScript & Modern JS;WebAssembly (Wasm);Compilers & Language Design;Haskell & Functional Programming;Elixir & Erlang;Ruby & Rails;Zig',
  'Software Engineering|Release notes;Architecture and patterns;Tooling and workflow;Incident and lesson;Tutorial of the week|Web Development;Mobile App Development;Software Architecture;Flutter;React & Next.js;Svelte & SolidJS;APIs, GraphQL & gRPC;Microservices & Event-Driven;SQL & Relational Databases;NoSQL & Distributed Databases;Testing, QA & Chaos Engineering;Low-Code & Developer Tools;Open Source & Maintainers;Game Dev (Unity & Unreal);Graphics, Shaders & WebGPU;Cloud & DevOps;Kubernetes & Containers;Linux & Kernel Hacking;DevSecOps & AppSec;Cybersecurity',
  'Emerging Tech & Gadgets|Big launches;Hands-on review;How it works;Industry moves;What comes next|Technology;Quantum Computing;Crypto & Web3;Blockchain & Smart Contracts;Zero-Knowledge Proofs;DeFi & Tokenomics;VR & Spatial Computing;Augmented Reality (AR);Robotics & ROS 2;Embedded Systems & IoT;RISC-V & Silicon Design;Automotive;Consumer Gadgets;Smartphones & Tablets;Wearables & Health Tech;Semiconductors;Drones;Self-Driving Cars;Electric Vehicles;Brain-Computer Interfaces',
  'Internet, Media & Creators|Trending now;Creator spotlight;Platform changes;Best of the week;Tools and tips|Hacker News Frontpage;HackerNoon Tech Stories;YouTube Feeds & Channels;Reddit Communities & Threads;X (Twitter) Threads & Voices;Quora Top Answers & Q&A;Flipboard Curated Magazines;Viral Internet Culture & Memes;Creator Economy & Influencers;Streaming & YouTube Trends;Podcasts & Audio Storytelling;Social Media News;Journalism & Media;Newsletter Industry;Digital Privacy;Online Safety;Fediverse & Mastodon;Live Streaming & Twitch;Media Literacy;Short-Form Video',
  'Science & Research|New discoveries;Paper of the week;Science explained;Researcher spotlight;What to watch|Science;Space;Mathematics;Computer Science;Scientific Breakthroughs;Google Research;Microsoft Research;IBM Research;Industry Research & Whitepapers;Bioinformatics & CompBio;Astronomy & Stargazing;Archaeology & Ancient Civilizations;Physics;Chemistry;Biology;Neuroscience;Genetics & Genomics;Medical Research;Earth Science & Geology;Oceans & Marine Science',
  'Business & Startups|Deals and funding;Founder story;Strategy insight;Tools and tactics;Lesson learned|Startups;Leadership & Management;Side Hustles & Solopreneurship;Freelancing & Consulting;E-Commerce & Dropshipping;Venture Capital;Small Business;Entrepreneurship;SaaS Business;Product Management;Business Strategy;Mergers & Acquisitions;Supply Chain & Logistics;Retail Industry;Family Business;Franchising;Bootstrapping;Business News;Corporate Governance;Indie Hackers',
  'Money & Investing|Market snapshot;Money move of the week;Explainer;Common mistakes;Money tip|Personal Finance;Markets;Investing & ETFs;FIRE & Early Retirement;Real Estate;Dividend Investing;Retirement Planning;Taxes & Tax Planning;Budgeting & Saving;Credit & Debt;Insurance;Economics;Banking;Fintech;Commodities & Gold;Forex & Currencies;Mutual Funds;Wealth Management;Financial Literacy;Options & Trading',
  'Careers & Work|Job market pulse;Skill to build;Career advice;Workplace trends;Career story|Careers;Productivity;Public Speaking & Communication;Remote Work;Job Hunting;Resumes & Interviews;Hiring & Recruiting;HR & People Ops;Future of Work;Workplace Culture;Personal Branding;Networking;Salary & Negotiation;Career Change;Internships & Graduates;Upskilling & Certifications;Time Management;Diversity & Inclusion;Gig Economy;Executive Coaching',
  'Marketing & Growth|Campaign spotlight;Tactic of the week;Channel updates;Metrics that matter;Swipe file|Marketing;SEO;Content Marketing;Email Marketing;Social Media Marketing;Growth Hacking;Branding;Copywriting;Paid Ads;Affiliate Marketing;Influencer Marketing;Marketing Analytics;Product Marketing;B2B Marketing;Community Building;Public Relations;Conversion Optimization;Video Marketing;Marketing Automation;Sales & Prospecting',
  'Health, Fitness & Wellbeing|Research roundup;Routine of the week;Nutrition note;Mind and recovery;Healthy habit|Health & Fitness;Longevity & Biohacking;Nutrition & Superfoods;Running, Cycling & Endurance;Yoga, Pilates & Mobility;Mental Wellbeing;Psychology & Human Behavior;Strength Training;Sleep Science;Women\'s Health;Men\'s Health;Senior Health;Weight Management;Meditation & Mindfulness;Diabetes Care;Heart Health;Public Health;Home Workouts;Physiotherapy & Recovery;Stress & Burnout',
  'Education & Learning|Learning research;Teaching tips;Tools and resources;Spotlight;Try this week|Education;Language Learning;Trivia, Fun Facts & Curiosities;EdTech;Online Courses;Homeschooling;Higher Education;Exam Preparation;Early Childhood Education;STEM Education;Teaching & Teachers;Lifelong Learning;Learning Science;Coding for Kids;Scholarships & Grants;Special Education;Student Life;School Leadership;Literacy & Reading;Education Policy',
  'Food & Drink|Recipe of the week;Ingredient spotlight;Technique;Where to eat and drink;Food story|Food & Recipes;Coffee, Tea & Craft Drinks;Baking & Pastry;Street Food & World Cuisine;Vegan & Plant-Based;Vegetarian Cooking;Indian Cuisine;Asian Cuisine;Mediterranean Cuisine;Restaurant Reviews;Wine;Craft Beer;Cocktails & Mixology;Meal Prep & Planning;Grilling & BBQ;Fermentation;Food Science;Food Industry News;Kitchen Gear;Quick Weeknight Dinners',
  'Travel & Outdoors|Destination spotlight;Deals and timing;Gear and packing;Local culture;Travel tip|Travel;Outdoors & Adventure;Solo Travel & Digital Nomads;Budget Travel & Points Hacking;National Parks & Wildlife;Tiny Homes & Van Life;Luxury Travel;Family Travel;Hiking & Trekking;Camping & Glamping;Road Trips;Cruises;Rail Travel;Travel Photography;Beaches & Islands;Climbing & Mountaineering;Food Travel;India Travel;Europe Travel;Business Travel',
  'Home, Garden & Pets|Seasonal to-do list;Project of the week;Product picks;Expert advice;Reader question|Home & Interior;Gardening;Pets;Minimalism & Decluttering;Interior Design;Home Renovation;Home Improvement & DIY;Home Automation;Cleaning & Organising;Houseplants;Vegetable Gardening;Urban & Balcony Gardening;Lawn & Landscaping;Dogs & Dog Training;Cat Care;Aquariums & Fishkeeping;Backyard Chickens;Horses & Equestrian;Pet Adoption & Rescue;Bird Keeping',
  'Family & Relationships|This week\'s focus;Expert advice;Activities to try;Real stories;Small habit|Parenting;Dating, Marriage & Relationships;Weddings & Event Planning;Pregnancy & Newborns;Toddler Years;Raising Teenagers;Single Parenting;Grandparenting;Adoption & Fostering;Family Activities;Friendship;Elder Care;Blended Families;Fatherhood;Motherhood;Screen Time & Kids;Neurodiversity & Families;Family Traditions;Work-Family Balance;Divorce & Co-Parenting',
  'Arts, Design & Photography|Inspiration;Technique;Tools and materials;Artist spotlight;Exhibitions and events|Design;Photography;Architecture & Urban Design;Street Art & Illustration;Graphic Design;UX & Product Design;Typography;Fine Art;Museums & Galleries;Art History;Digital Art;Animation;Sculpture;Painting & Drawing;Dance;Theatre & Performing Arts;Calligraphy & Lettering;Industrial Design;Motion Design;Film Photography',
  'Books, Writing & Ideas|New releases;Review;Author spotlight;Reading list;Quote of the week|Books;Creative Writing & Storytelling;Poetry & Literature;Philosophy & Stoicism;Literary Fiction;Non-Fiction Books;Science Fiction & Fantasy;Mystery & Thrillers;Romance Novels;Children\'s Books;Young Adult Books;Self-Publishing;Book Clubs;Audiobooks;Essays & Longreads;Biography & Memoir;Classic Literature;Screenwriting;Big Ideas;Writing Tools & Workflows',
  'Entertainment & Pop Culture|New releases;Reviews;What everyone is talking about;Hidden gems;Coming soon|Music;Film & TV;Gaming;Anime & Manga;Comics & Graphic Novels;Comedy & Satire;Celebrity & Pop Culture;K-Pop & Global Music;True Crime & Mysteries;Esports & Competitive Gaming;Indian Cinema;Hollywood Box Office;Streaming Services;Classical Music;Jazz & Blues;Hip-Hop & R&B;Rock & Metal;Indie Games;Retro Gaming;Music Production',
  'Sports|Results and recap;Player spotlight;Transfers and news;Upcoming fixtures;Stat of the week|Sports;Football (Soccer);Cricket;Basketball;American Football;Baseball;Tennis;Formula 1;Golf;Rugby;Ice Hockey;Athletics & Olympics;Badminton;Table Tennis;Swimming;Boxing & MMA;Women\'s Sports;Fantasy Sports;Sports Business;Volleyball',
  'Environment, Energy & Climate|Top story;Policy watch;Solutions and technology;Local action;What you can do|Climate;Energy;Agriculture;Zero-Waste & Eco Living;Renewable Energy;Solar Power;Sustainability;Wildlife Conservation;Biodiversity;Water & Rivers;Air Quality;Recycling;Circular Economy;ESG & Green Finance;Climate Tech;Carbon Markets;Forests & Reforestation;Extreme Weather;Nuclear Energy;Green Building',
  'Society, Law & Local News|Top stories;Policy and law;Community voices;Events and dates;Explainer|Law & Policy;Local News;History & Culture;Good News & Uplifting Stories;Events;World News;Geopolitics;Elections & Democracy;Human Rights;Civic Tech;Public Safety;Transport & Commuting;Housing & Homelessness;Disability & Accessibility;Gender Equality;Rural Life;Festivals & Celebrations;City Guides;Courts & Justice;Social Enterprise',
  'Faith & Community|Reflection of the week;Community news;Upcoming gatherings;Service opportunities;Prayer and gratitude|Faith & Community;Nonprofits & Volunteering;Christianity;Catholic Faith;Bible Study;Prayer & Devotion;Youth Ministry;Church News;Worship Music;Theology;Islam;Hinduism;Buddhism;Judaism;Sikhism;Interfaith Dialogue;Missions & Outreach;Spirituality;Charity & Giving;Community Groups',
  'Hobbies & Collecting|Project of the week;Technique;Gear and supplies;Maker spotlight;Community picks|Woodworking & Maker Culture;3D Printing & Cosplay;Board Games & Tabletop RPGs;Chess & Strategy Puzzles;Arts & Crafts;Watches, EDC & Collectibles;Thrifting & Vintage Finds;Knitting & Crochet;Sewing & Quilting;Scale Models;LEGO & Brick Building;Coin Collecting;Stamp Collecting;Crosswords & Word Puzzles;Trading Card Games;Amateur Radio;Fishing;Origami & Paper Crafts;Pottery & Ceramics;Magic & Illusion',
  'Fashion, Beauty & Style|Trends;Style tips;Product picks;Brand spotlight;Care and sustainability|Fashion & Beauty;Sneakers & Streetwear;Skincare;Makeup;Haircare;Men\'s Style;Women\'s Fashion;Sustainable Style;Luxury Brands;Jewellery;Fragrance & Perfume;Fashion Week;Indian Ethnic Wear;Modest Fashion;Plus-Size Fashion;Personal Style & Wardrobe;Nail Art;Fashion Business;Grooming;Accessories & Handbags'
];

(function () {
  const own = new Map(NL.topicOverrides.map(line => { const [n, s] = line.split('|'); return [n.toLowerCase(), s.split(';')]; }));
  /* NL.topicGroups: [{ name, subs, topics }] for the grouped picker */
  NL.topicGroups = NL.topicGroupData.map(line => { const [name, subs, topics] = line.split('|'); return { name, subs: subs.split(';'), topics: topics.split(';') }; });
  /* NL.categories: one entry per topic, { name, group, subs }, as callers have always used it */
  NL.categories = [];
  NL.topicGroups.forEach(g => g.topics.forEach(t => NL.categories.push({ name: t, group: g.name, subs: own.get(t.toLowerCase()) || g.subs })));
  const byName = new Map(NL.categories.map(c => [c.name.toLowerCase(), c]));
  NL.topicPresets = NL.categories.map(c => c.name);
  NL.categoryOf = name => byName.get(String(name || '').trim().toLowerCase());
  NL.groupOf = name => { const c = NL.categoryOf(name); return c ? c.group : ''; };
})();

/* Guard against NSFW / adult content in user-created or renamed topics */
NL.isNsfwTopic = function (text) {
  const raw = String(text || '').toLowerCase();
  if (!raw.trim()) return false;
  const nsfwWords = /\b(nsfw|porn|pornography|pornhub|xvideos|xnxx|onlyfans|fansly|chaturbate|hentai|ecchi|doujin|ahegao|erotica|erotic|xxx|adult\s+content|adult\s+video(?:s)?|adult\s+film(?:s)?|adult\s+entertainment|camgirl|cam\s*girl|cam\s*site|strip\s*club|stripper|escort(?:s)?|prostitution|brothel|fetish|bdsm|boobs|tits|milf|blowjob|handjob|masturbat\w*|orgasm|dildo|vibrator|nude(?:s)?|nudity|naked|playboy|penthouse|explicit\s+sex|hardcore\s+sex|lewd|rule\s*34|r34|sex\s+tape|sex\s+toy(?:s)?|incest|bestiality)\b/i;
  if (nsfwWords.test(raw)) return true;
  const compact = raw.replace(/[^a-z0-9]/g, '');
  return /(nsfw|pornhub|xvideos|xnxx|onlyfans|chaturbate|hentai|erotica|rule34)/.test(compact);
};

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
  ['Spotify', 'https://open.spotify.com/'], ['Kaggle', 'https://www.kaggle.com/'], ['Quora', 'https://'], ['Hacker News', 'https://news.ycombinator.com/user?id='], ['Flipboard', 'https://flipboard.com/@'], ['RSS feed', 'https://'], ['Newsletter', 'https://']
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
