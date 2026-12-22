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

export const tagline = 'I build backend systems that keep working when things break.';

/** Each job has one measured number. The balloon carries it past, drawn from as many pixels as it counts. */
export const jobs = [
    {
        id: 'cloudflare',
        company: 'Cloudflare',
        role: 'Software engineer intern, Jul to Sep 2026',
        value: '77%',
        sentence:
            'The analytics pipeline handles 100 million events a second. In controlled outage tests it now keeps 77% of them, up from 51%.',
    },
    {
        id: 'itestra',
        company: 'itestra',
        role: 'Intern, then working student, 2025 to 2026',
        value: '40%',
        sentence: 'I rewrote about 31,000 lines of COBOL health-insurance logic in Java. The code is 40% smaller now.',
    },
    {
        id: 'check24',
        company: 'CHECK24',
        role: 'Intern, Aug to Sep 2025',
        value: '150 ms',
        sentence:
            'I moved the calls that can wait onto a queue. The P95 of the first response fell by half, to about 150 ms.',
    },
    {
        id: '4process',
        company: '4process',
        role: 'Intern, Jul to Aug 2024',
        value: '5,000',
        sentence: 'I wrote a Java tool that validates more than 5,000 bulk edits a second.',
    },
];
