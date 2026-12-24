export const site = {
    name: 'Thomas Breindl',
    role: 'Software engineer',
    status: 'CS student',
    location: 'Passau, Germany',
    email: 'contact@thomasbreindl.me',
    url: 'https://thomasbreindl.me',
};

export const socials = [
    { label: 'GitHub', handle: '@Aquitano', href: 'https://github.com/Aquitano' },
    {
        label: 'LinkedIn',
        handle: 'thomas-breindl',
        href: 'https://www.linkedin.com/in/thomas-breindl/',
    },
    {
        label: 'X',
        handle: '@breindlthomas',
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

/** Who waits on the ground. */
export const facts = {
    student: 'I study computer science in Passau, Germany.',
    languages: 'German, native · English, C1',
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
            'I added compaction to an analytics pipeline that handles 100 million events a second. It combines event summaries when downstream systems fail.',
            "I built Docker tests that force pipeline failures and wrote what became my team's standard Cloudflare Workers integration.",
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
            'I rewrote about 31,000 lines of COBOL in Java with Quarkus. I used Jakarta Batch to process records in chunks.',
            'I built a library that maps binary COBOL records to Java objects, replacing handwritten parsers.',
            'I designed an ID allocation scheme that reserves blocks from database sequences, so parallel batch workers never contend on per-record sequence access.',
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
            'I used JMS to queue noncritical provider calls in ActiveMQ. About 95% of requests got a response within that time.',
            "I tracked each provider's performance with Prometheus and Grafana in a system handling 1.5 million events a day.",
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
            'I wrote a Java tool that exports SAP Sales Cloud records to Excel and checks every bulk edit before it is applied.',
            'I built an internal idea database with SAP Fiori Elements to streamline proposal and workflow management.',
        ],
    },
];

/** How I work with coding agents, and the tools that I built for it. */
export const agents = {
    text: 'I write the brief and check the result. In between, several agents work side by side, each in its own checkout, and a reviewer that has not seen the work looks for bugs.',
    built: 'Tools I built for it',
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

type Place = { x: number; y: number };

/** `upright` is where it is on a screen that is higher than wide, if the picture is another one there. */
type Spot = Place & { upright?: Place };

/** What a visitor can do beside a job or a text. */
export type Demo = {
    /** One line that says what to do. */
    does?: string;
    /** The same thing without what I built and with it. */
    ways?: { before: string; after: string };
    /** What a single key does. */
    key?: string;
    /** The key that lets something go wrong. */
    spoils?: string;
    /** What the arrow keys change in the picture, and how far that goes. */
    slides?: { names: string; most: number };
    /** Names of the parts of the picture, by where they are in it. */
    labels: (Spot & { says: string })[];
    /** Where the picture says what it has counted. */
    tells: Spot[];
    /** What it all shows, for whoever cannot see it. */
    shows: string;
};

export const demos = new Map<string, Demo>([
    [
        'agents',
        {
            key: 'Hand out the brief',
            spoils: 'Break a piece',
            labels: [
                { says: 'Brief', x: 19, y: 78, upright: { x: 21, y: 151 } },
                { says: 'Result', x: 69, y: 78, upright: { x: 71, y: 151 } },
                { says: 'Reviewer', x: 133, y: 78, upright: { x: 131, y: 151 } },
                { says: 'Agent 1', x: 186, y: 76, upright: { x: 27, y: 62 } },
                { says: 'Agent 2', x: 240, y: 67, upright: { x: 80, y: 56 } },
                { says: 'Agent 3', x: 292, y: 79, upright: { x: 133, y: 64 } },
            ],
            tells: [{ x: 139, y: 24, upright: { x: 138, y: 95 } }],
            shows: 'I hand one brief to three agents. Each works on its piece in a checkout of its own. A reviewer looks at every piece, finds a bug in one and sends it back. Once it is mended, all three fit together.',
        },
    ],
    [
        'cloudflare',
        {
            does: 'Run the outage test',
            ways: { before: 'Without compaction', after: 'With compaction' },
            labels: [{ says: 'Buffer', x: 27, y: 100 }],
            tells: [{ x: 109, y: 100 }],
            shows: 'In outage tests, the pipeline kept 51% of events without compaction and 77% with it.',
        },
    ],
    [
        'itestra',
        {
            does: 'Pick a file',
            ways: { before: 'COBOL', after: 'Java' },
            slides: { names: 'Files in Java', most: 10 },
            labels: [],
            tells: [{ x: 80, y: -2 }],
            shows: 'The Java version has 40% less code than the COBOL version and follows the same rules.',
        },
    ],
    [
        'check24',
        {
            does: 'Send a request',
            ways: { before: 'Without queue', after: 'With queue' },
            labels: [
                { says: 'Provider', x: 141, y: 82 },
                { says: '150 ms', x: 80, y: 103 },
            ],
            tells: [
                { x: 28, y: 52 },
                { x: 138, y: 103 },
                { x: 98, y: 82 },
            ],
            shows: 'With the queue, the first response comes before the provider call has run. Without it, the response waits for that call.',
        },
    ],
    [
        '4process',
        {
            does: 'Draw on the table',
            key: 'Add wrong edits',
            labels: [],
            tells: [{ x: 62, y: 66 }],
            shows: 'The check goes through 5,000 edits in under a second and flags the wrong ones.',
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
