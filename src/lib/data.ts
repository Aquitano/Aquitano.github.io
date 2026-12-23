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

/**
 * Each job has one measured number. The balloon carries it past, drawn from as many pixels as it counts. `context` has
 * room for three sentences, and `screens` is how much scrolling the job gets.
 */
export const jobs = [
    {
        id: 'cloudflare',
        company: 'Cloudflare',
        role: 'Software engineer intern, Jul to Sep 2026',
        value: '77%',
        screens: 1.7,
        context:
            'I added compaction to an analytics pipeline that handles 100 million events a second. When downstream systems fail, it combines event summaries. In controlled outage tests with Docker, the pipeline kept 77% of events, up from 51%.',
    },
    {
        id: 'itestra',
        company: 'itestra',
        role: 'Intern, then working student, 2025 to 2026',
        value: '40%',
        screens: 1.45,
        context:
            'I rewrote about 31,000 lines of COBOL in Java with Quarkus. The same health insurance rules took 40% less code.',
    },
    {
        id: 'check24',
        company: 'CHECK24',
        role: 'Intern, Aug to Sep 2025',
        value: '150 ms',
        screens: 1.45,
        context:
            'I used JMS to queue noncritical provider calls in ActiveMQ. In production, the p95 time to first response fell by half to about 150 ms. The system handles 1.5 million events a day.',
    },
    {
        id: '4process',
        company: '4process',
        role: 'Intern, Jul to Aug 2024',
        value: '5,000',
        screens: 1.3,
        context: 'I wrote a Java tool that checks more than 5,000 edits a second during bulk updates.',
    },
];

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
