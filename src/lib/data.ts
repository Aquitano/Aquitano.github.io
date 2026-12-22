export const site = {
    name: 'Thomas Breindl',
    role: 'Software Engineer',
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
        label: 'X / Twitter',
        handle: '@breindlthomas',
        href: 'https://x.com/breindlthomas',
    },
];

/** The two halves of the sentence at the start of the page. The burst writes the second one once more. */
export const taglineHalves = { claim: 'I build backend systems that', proof: 'keep working when things break.' };

export const tagline = `${taglineHalves.claim} ${taglineHalves.proof}`;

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
            'The analytics pipeline handles 100 million events a second. In controlled outage tests it now keeps 77% of them, up from 51%.',
    },
    {
        id: 'itestra',
        company: 'itestra',
        role: 'Intern, then working student, 2025 to 2026',
        value: '40%',
        screens: 1.45,
        context: 'I rewrote about 31,000 lines of COBOL health-insurance logic in Java. The code is 40% smaller now.',
    },
    {
        id: 'check24',
        company: 'CHECK24',
        role: 'Intern, Aug to Sep 2025',
        value: '150 ms',
        screens: 1.45,
        context:
            'I moved the calls that can wait onto a queue. The P95 of the first response fell by half, to about 150 ms.',
    },
    {
        id: '4process',
        company: '4process',
        role: 'Intern, Jul to Aug 2024',
        value: '5,000',
        screens: 1.3,
        context: 'I wrote a Java tool that validates more than 5,000 bulk edits a second.',
    },
];

/** What the page says around the address. The address itself copies on a click. */
export const contact = {
    heading: 'Got an interesting problem?',
    copies: 'Copy email address',
    copied: 'Copied',
    failed: 'Select the address and copy it',
};

export const homeCloud = {
    /** The clouds write one word after the other, and the last one starts a new line. */
    words: ['My', 'own', 'cloud'],
    text: 'At home I run my own servers on NixOS and Proxmox, behind Traefik and WireGuard, and set them up with Ansible.',
};

export const cue = 'Scroll to launch';
