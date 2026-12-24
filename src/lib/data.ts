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

export const tagline = `${taglineHalves.claim} ${taglineHalves.proof}`;

/** The end of the second half, which does what it says. */
export const breaks = 'break.';

/** What the page calls its parts. */
export const headings = { jobs: "Where I've worked", projects: 'Projects', stack: 'Stack' };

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
    /** The one measured number. Its row opens to a picture of it, drawn from as many pixels as it counts. */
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

type Tool = {
    name: string;
    /** Where I used it, which is on the back of its tile. */
    at?: string;
};

export const stack: { label: string; text?: string; tools: Tool[] }[] = [
    {
        label: 'Backend',
        tools: [
            { name: 'Go', at: 'aqt-sync' },
            { name: 'Java', at: 'itestra' },
            { name: 'Kotlin', at: 'aqt-health' },
            { name: 'Rust', at: 'ChillFlow' },
            { name: 'Quarkus', at: 'itestra' },
            { name: 'Spring Boot' },
            { name: 'Jakarta Batch', at: 'itestra' },
            { name: 'ActiveMQ / JMS', at: 'CHECK24' },
            { name: 'SQL' },
        ],
    },
    {
        label: 'Frontend',
        tools: [
            { name: 'TypeScript', at: 'FrontiersToSpace' },
            { name: 'React', at: 'FrontiersToSpace' },
            { name: 'Next.js', at: 'aqt-health' },
            { name: 'SolidJS' },
            { name: 'Astro', at: 'FrontiersToSpace' },
            { name: 'Tailwind', at: 'FrontiersToSpace' },
        ],
    },
    {
        label: 'Infrastructure',
        tools: [
            { name: 'Docker', at: 'Cloudflare' },
            { name: 'Linux' },
            { name: 'GitHub Actions' },
            { name: 'Cloudflare Workers', at: 'Cloudflare' },
            { name: 'PostgreSQL', at: 'aqt-health' },
            { name: 'ClickHouse' },
            { name: 'Prometheus', at: 'CHECK24' },
            { name: 'Grafana', at: 'CHECK24' },
        ],
    },
    {
        label: 'My own cloud',
        text: 'I run NixOS and Proxmox at home. I set up my servers with Ansible and connect over WireGuard.',
        tools: [
            { name: 'NixOS', at: 'At home' },
            { name: 'Proxmox', at: 'At home' },
            { name: 'Traefik' },
            { name: 'WireGuard', at: 'At home' },
            { name: 'Ansible', at: 'At home' },
        ],
    },
];

export const cue = 'Scroll to launch';

/** What the keys below the pictures say: what a visitor can do, what is going on then, and how it ends, which is only read aloud. */
export const operations = {
    cloudflare: {
        does: 'Try without compaction',
        says: 'Without compaction',
        ends: 'In outage tests, the pipeline kept 51% of events without compaction and 77% with it.',
    },
    check24: {
        does: 'Send a request',
        says: 'Send another',
        ends: 'The first response came before the queued provider call ran.',
    },
    itestra: { does: 'Cut the code', says: 'Cutting', ends: 'The same rules are left with 40% less code.' },
    '4process': { does: 'Add wrong edits', says: 'Checking', ends: 'The check caught the wrong edits.' },
    'aqt-sync': { does: 'Knock out tiles', says: 'Restoring', ends: 'The restored logo matches the original.' },
    'aqt-health': { does: 'Take the pulse', says: 'Beating', ends: 'The heart rests again.' },
    'chill-flow': { does: 'Play', says: 'Playing', ends: 'The music has stopped.' },
    bettergaming: { does: 'Spin the coin', says: 'Spinning', ends: 'The coin lies still.' },
    'griffin-energy': { does: 'Shake the can', says: 'Shaking', ends: 'The can is empty.' },
    'frontiers-to-space': { does: 'Drag across the chart' },
};

export const isOperable = (id: string): id is keyof typeof operations => id in operations;

/** What the key below the flight says while somebody moves the probe. */
export const readingOf = (metres: number, clock: string) =>
    `${metres.toLocaleString('en', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m, ${clock} UTC`;
