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

/** What the board above the list of all jobs says. */
export const allJobs = "Where I've worked";

/** Who is behind all of it, which stands beside the cloud at home. */
export const facts = {
    technologies:
        'Java, Quarkus, Jakarta Batch, ActiveMQ, Docker, Cloudflare Workers, Prometheus, Grafana, NixOS, Ansible',
    student: 'I study computer science in Passau, Germany.',
    languages: 'German, native · English, C1',
};

export type Job = {
    id: string;
    company: string;
    role: string;
    dates: string;
    /** The one measured number, which the balloon carries past, drawn from as many pixels as it counts. */
    value: string;
    /** What the number counts. The two are read as one sentence, and `compared` ends it where there is room. */
    result: string;
    compared?: string;
    context: string;
    /** What else came out of it, one step deeper. */
    also?: string;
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
        context:
            'I added compaction to an analytics pipeline that handles 100 million events a second. It combines event summaries when downstream systems fail.',
        also: "I built Docker tests that force pipeline failures and wrote what became my team's standard Cloudflare Workers integration.",
    },
    {
        id: 'itestra',
        company: 'itestra',
        role: 'Intern, then working student',
        dates: 'Mar to Jul 2025, Oct 2025 to Jun 2026',
        value: '40%',
        result: 'less code for the same health insurance rules',
        context:
            'I rewrote about 31,000 lines of COBOL in Java with Quarkus. I used Jakarta Batch to process records in chunks.',
        also: 'I built a library that maps binary COBOL records to Java objects, replacing handwritten parsers.',
    },
    {
        id: 'check24',
        company: 'CHECK24',
        role: 'Software engineering intern',
        dates: 'Aug to Sep 2025',
        value: '150 ms',
        result: 'to first response in production',
        compared: 'down by half',
        context:
            'I used JMS to queue noncritical provider calls in ActiveMQ. About 95% of requests got a response within that time.',
        also: "I tracked each provider's performance with Prometheus and Grafana in a system handling 1.5 million events a day.",
    },
    {
        id: '4process',
        company: '4process',
        role: 'Software development intern',
        dates: 'Jul to Aug 2024',
        value: '5,000',
        result: 'bulk edits checked in under a second',
        context:
            'I wrote a Java tool that exports SAP Sales Cloud records to Excel and checks every bulk edit before it is applied.',
    },
];

/** From the first year in the dates of a job to the last. */
export const yearsOf = (dates: string) => {
    const years = dates.match(/\d{4}/g) ?? [];

    return [...new Set([years.at(0), years.at(-1)])].join(' to ');
};

/** What the switch between the two texts of a job says. */
export const deeper = { more: 'More', back: 'Back' };

/** What the page says around the address. The address itself copies on a click. */
export const contact = {
    heading: 'What needs to keep running?',
    copies: 'Copy email address',
    copied: 'Email address copied.',
    failed: 'Copy the selected address.',
};

export const homeCloud = {
    /** The clouds write one word after the other, and the last one starts a new line. */
    words: ['My', 'own', 'cloud'],
    text: 'I run NixOS and Proxmox at home. I set up my servers with Ansible and connect over WireGuard.',
};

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
    '4process': { does: 'Add wrong edits', says: 'Checking', ends: 'The check caught the wrong edits.' },
    'aqt-sync': { does: 'Knock out tiles', says: 'Restoring', ends: 'The restored logo matches the original.' },
    'frontiers-to-space': { does: 'Drag across the chart' },
};

export const isOperable = (id: string): id is keyof typeof operations => id in operations;

/** What the key below the flight says while somebody moves the probe. */
export const readingOf = (metres: number, clock: string) =>
    `${metres.toLocaleString('en', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} m, ${clock} UTC`;
