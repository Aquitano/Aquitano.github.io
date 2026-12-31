export const site = {
    name: 'Thomas Breindl',
    role: 'Software engineer',
    email: 'contact@thomasbreindl.me',
    url: 'https://thomasbreindl.me',
};

export const socials = [
    { label: 'GitHub', href: 'https://github.com/Aquitano' },
    {
        label: 'LinkedIn',
        href: 'https://www.linkedin.com/in/thomas-breindl/',
    },
    {
        label: 'X',
        href: 'https://x.com/breindlthomas',
    },
];

/** The first words of the page, in one size with the sentence below. */
export const greeting = "Hi, I'm Thomas.";

/** The words of both that a plane underlines. */
export const marked = ['Thomas', 'backend systems'];

/** The two halves of the sentence at the start of the page. The burst writes the second one once more. */
export const taglineHalves = { claim: 'I build backend systems that', proof: 'keep working when things break.' };

/** The end of the second half, which does what it says. */
export const breaks = 'break.';

/** What the page calls its parts. */
export const headings = {
    jobs: "Where I've worked",
    agents: 'Working with agents',
    projects: 'Projects',
    stack: 'Stack',
};

/** The tools that I built for my work with coding agents. */
export const agents = {
    text: 'I built these tools for it.',
    tools: [
        {
            name: 'aqt-rig',
            language: 'Go',
            does: 'Gives Claude Code and Codex the same instructions, skills and MCP servers on every machine.',
            href: 'https://github.com/Aquitano/aqt-rig',
        },
        {
            name: 'Turnstash',
            language: 'TypeScript',
            does: 'Searches past agent sessions and shows what each model request cost.',
            href: 'https://github.com/Aquitano/aqt/tree/main/apps/turnstash',
        },
        {
            name: 'Notch',
            language: 'Swift',
            does: 'Lets me approve what an agent wants to do from the notch of my MacBook.',
            href: 'https://github.com/Aquitano/aqt/tree/main/apps/notch',
        },
    ],
};

/** Who waits on the ground. */
export const facts = {
    student: 'I study computer science in Passau, Germany.',
};

export type Job = {
    id: string;
    company: string;
    role: string;
    dates: string;
    /** The one measured number. */
    value: string;
    /** What the number counts. The two are read as one sentence, and `compared` ends it. */
    result: string;
    compared?: string;
    /** Everything that came out of it, which the row of the job opens to. */
    did: string[];
};

export const jobs: Job[] = [
    {
        id: 'cloudflare',
        company: 'Cloudflare',
        role: 'Software engineering intern',
        dates: 'Jul to Sep 2026',
        value: '77%',
        result: 'of events kept in outage tests',
        compared: 'previously 51%',
        did: [
            'Our analytics pipeline handles 100 million events a second. While downstream systems are down, the compaction I built merges event summaries, so more of them fit in the buffer.',
            "I built the Docker tests that force these failures. I also wrote what became my team's standard integration. It lets teams inside Cloudflare use the pipeline from their Workers.",
        ],
    },
    {
        id: 'itestra',
        company: 'itestra',
        role: 'Intern, then working student',
        dates: 'Mar to Jul 2025, Oct 2025 to Jun 2026',
        value: '40%',
        result: 'less code for the same health insurance rules',
        did: [
            'I rewrote about 31,000 lines of COBOL in Java with Quarkus.',
            'Our tests compared the results of both versions. We also changed inputs on purpose, to see whether the tests would notice.',
            'I built a library that turns binary COBOL records into Java objects. It replaced the handwritten parsers.',
            'Parallel batch workers need unique IDs. I let each one reserve a block of them, so they no longer meet at the database for every record.',
        ],
    },
    {
        id: 'check24',
        company: 'CHECK24',
        role: 'Software engineering intern',
        dates: 'Aug to Sep 2025',
        value: '150 ms',
        result: 'to first response in production',
        compared: 'down by half',
        did: [
            'Responses waited for calls to providers, even for noncritical ones. I moved those into an ActiveMQ queue. Now 95% of requests get a first response within about 150 ms.',
            'The system handles 1.5 million events a day. I tracked how each provider performs with Prometheus and Grafana.',
        ],
    },
    {
        id: '4process',
        company: '4process',
        role: 'Software development intern',
        dates: 'Jul to Aug 2024',
        value: '5,000',
        result: 'bulk edits checked in under a second',
        did: [
            'People edited records in Excel and often broke the HTML in them by accident. My Java tool finds that before SAP Sales Cloud applies the edits.',
            'I built an internal idea database with SAP Fiori Elements, to manage proposals and workflows.',
        ],
    },
];

type Label = { says: string; x: number; y: number };

/** What a visitor can do beside a job. */
export type Demo = {
    /** One line that says what to do. */
    does: string;
    /** The same thing without what I built and with it. */
    ways?: { before: string; after: string };
    /** What a single key does. */
    key?: string;
    /** What the arrow keys change in the picture, and how far that goes. */
    slides?: { names: string; most: number };
    /** Names of the parts of the picture, by where they are in it. */
    labels: Label[];
    /** Where the picture says what it has counted. */
    tells: Omit<Label, 'says'>[];
    /** What it all shows, for whoever cannot see it. */
    shows: string;
};

export const demos = new Map<string, Demo>([
    [
        'cloudflare',
        {
            does: 'Run the outage test',
            ways: { before: 'Without compaction', after: 'With compaction' },
            labels: [{ says: 'Buffer', x: 27, y: 100 }],
            tells: [
                { x: 100, y: -5 },
                { x: 109, y: 100 },
            ],
            shows: 'In outage tests, the pipeline kept 51% of events without compaction and 77% with it.',
        },
    ],
    [
        'itestra',
        {
            does: 'Pick any file to rewrite it',
            ways: { before: 'All in COBOL', after: 'All in Java' },
            slides: { names: 'Files in Java', most: 10 },
            labels: [{ says: 'Same results in the tests', x: 80, y: 109 }],
            tells: [{ x: 80, y: -5 }],
            shows: 'The Java version has 40% less code than the COBOL version and follows the same rules.',
        },
    ],
    [
        'check24',
        {
            does: 'Send a request',
            ways: { before: 'Without queue', after: 'With queue' },
            labels: [
                { says: 'Provider', x: 143, y: 82 },
                { says: 'Server', x: 130, y: 26 },
                { says: '150 ms', x: 80, y: 103 },
                { says: '300 ms', x: 143, y: 103 },
            ],
            tells: [
                { x: 80, y: -5 },
                { x: 28, y: 52 },
                { x: 98, y: 82 },
            ],
            shows: 'With the queue, the first response comes before the provider call has run. Without it, the response waits for that call.',
        },
    ],
    [
        '4process',
        {
            does: 'Draw broken cells into the table',
            key: 'Add some for me',
            labels: [],
            tells: [
                { x: 62, y: 64 },
                { x: 62, y: 79 },
            ],
            shows: 'The check goes through 5,000 edits in under a second and flags every cell whose HTML is broken.',
        },
    ],
]);

/** From the first year in the dates of a job to the last. */
export const yearsOf = (dates: string) => {
    const years = dates.match(/\d{4}/g) ?? [];

    return [...new Set([years.at(0), years.at(-1)])].join(' to ');
};

/** What the page says around the address. The address itself copies on a click. */
export const contact = {
    heading: 'What needs to keep running?',
    copies: 'Copy email address',
    copied: 'Email address copied.',
    failed: 'Copy the selected address.',
};

export type Tool = {
    name: string;
    /** Where I used it, which its tile says when somebody asks. */
    at?: string;
};

export const stack: { label: string; text?: string; tools: Tool[] }[] = [
    {
        label: 'Backend',
        tools: [
            { name: 'Go', at: 'aqt-sync' },
            { name: 'Java', at: 'itestra' },
            { name: 'Kotlin', at: 'aqt-health' },
            { name: 'TypeScript', at: 'Turnstash' },
            { name: 'Rust', at: 'ChillFlow' },
            { name: 'Quarkus', at: 'itestra' },
            { name: 'Ktor', at: 'aqt-health' },
            { name: 'Effect', at: 'Turnstash' },
            { name: 'Jakarta Batch', at: 'itestra' },
            { name: 'ActiveMQ / JMS', at: 'CHECK24' },
            { name: 'Spring Boot' },
            { name: 'Bun' },
            { name: 'Hono' },
        ],
    },
    {
        label: 'Data',
        tools: [
            { name: 'PostgreSQL', at: 'aqt-health' },
            { name: 'SQLite', at: 'aqt-sync' },
            { name: 'Drizzle', at: 'Turnstash' },
            { name: 'ClickHouse' },
        ],
    },
    {
        label: 'Frontend',
        tools: [
            { name: 'React', at: 'Turnstash' },
            { name: 'Astro', at: 'This page' },
            { name: 'Tailwind', at: 'This page' },
            { name: 'TanStack Start' },
            { name: 'Next.js' },
        ],
    },
    {
        label: 'Infrastructure',
        tools: [
            { name: 'Docker', at: 'Cloudflare' },
            { name: 'Cloudflare Workers', at: 'Cloudflare' },
            { name: 'Prometheus', at: 'CHECK24' },
            { name: 'Grafana', at: 'CHECK24' },
            { name: 'OpenTelemetry', at: 'Turnstash' },
            { name: 'GitHub Actions', at: 'aqt-rig' },
            { name: 'Linux' },
        ],
    },
    {
        label: 'My own server',
        text: 'I run my apps on a server of my own with Docker Compose. Ansible and Pulumi set it up, and Tailscale connects my machines.',
        tools: [
            { name: 'Ansible', at: 'My server' },
            { name: 'Pulumi', at: 'My server' },
            { name: 'Caddy', at: 'My server' },
            { name: 'Tailscale', at: 'My server' },
        ],
    },
];

export const cue = 'Scroll to launch';

/** What the keys below the pictures say: what a visitor can do, what is going on then, and how it ends, which is only read aloud. */
export const operations = {
    'aqt-sync': { does: 'Knock out tiles', says: 'Restoring', ends: 'The restored logo matches the original.' },
    'aqt-health': { does: 'Take the pulse', says: 'Beating', ends: 'The heart rests again.' },
    'chill-flow': { does: 'Move the bars', says: 'Moving', ends: 'The bars stand still again.' },
    bettergaming: { does: 'Spin the coin', says: 'Spinning', ends: 'The coin lies still.' },
    'griffin-energy': { does: 'Shake the can', says: 'Shaking', ends: 'The can is empty.' },
    'frontiers-to-space': { does: 'Drag across the chart' },
};

export const isOperable = (id: string): id is keyof typeof operations => id in operations;

/** What the key below the flight says while somebody moves the probe. */
export const readingOf = (metres: number, clock: string) =>
    `${metres.toLocaleString('en', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m, ${clock} UTC`;
