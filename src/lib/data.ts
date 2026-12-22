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

/**
 * Each job has one measured figure, drawn from as many pixels as `legend` says. The drawings are in src/assets/figures/,
 * where `<id>-before.png` is the figure it started from.
 */
export const jobs = [
    {
        id: 'cloudflare',
        company: 'Cloudflare',
        role: 'Software engineer intern, Jul to Sep 2026',
        value: '77%',
        sentence: 'of events kept in controlled outage tests, up from 51%. The pipeline handles 100M a second.',
        legend: [
            { look: 'kept', text: 'One pixel is one event in a thousand.' },
            { look: 'changed', text: 'Orange ones used to be lost.' },
        ],
    },
    {
        id: 'itestra',
        company: 'itestra',
        role: 'Intern, then working student, 2025 to 2026',
        value: '40%',
        sentence: 'less code after I rewrote 31K lines of COBOL health-insurance logic in Java.',
        legend: [
            { look: 'kept', text: 'One pixel is 100 lines.' },
            { look: 'changed', text: 'Orange ones are gone.' },
        ],
    },
    {
        id: 'check24',
        company: 'CHECK24',
        role: 'Intern, Aug to Sep 2025',
        value: '150 ms',
        sentence: 'is about the P95 of a first response in production, half of what it was.',
        legend: [
            { look: 'kept', text: 'One pixel is one millisecond.' },
            { look: 'dim', text: 'The dim run is the old response. Both play five times slower.' },
        ],
        fillSeconds: 0.75,
        slowSeconds: 1.5,
    },
    {
        id: '4process',
        company: '4process',
        role: 'Intern, Jul to Aug 2024',
        value: '5,000',
        sentence: 'and more bulk edits checked every second, before they reach SAP Sales Cloud.',
        legend: [{ look: 'kept', text: 'One pixel is one edit. All of them light up within a second.' }],
        fillSeconds: 1,
    },
];
