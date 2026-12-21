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

export const manifesto =
    'I build software end to end, from outage handling inside a 100M events/s analytics pipeline to Java services rewritten from legacy COBOL and web interfaces I design myself.';

export const experience = [
    {
        company: 'Cloudflare',
        role: 'Software Engineer',
        type: 'Intern, Analytics & Alerts',
        period: ['Jul to Sep 2026'],
        chart: {
            value: '77%',
            caption: 'of events kept in controlled outage tests, up from 51%',
            columns: 20,
            pitch: 15,
            gap: 3,
            total: 100,
            from: 51,
            to: 77,
            seconds: 1.6,
        },
        highlights: [
            'Shipped a compaction path for an analytics pipeline at 100M events/s that merges aggregates during downstream outages, raising retention from 51% to 77% in controlled outage tests',
            'Built a reproducible fault-injection harness for the full pipeline in Docker that compares retention, CPU, memory, and throughput with compaction on and off before rollout',
            "Wrote a Cloudflare Workers reference integration and Grafana dashboard for the pipeline, now the team's canonical implementation and onboarding example",
        ],
    },
    {
        company: 'itestra',
        role: 'Software Engineer',
        type: 'Intern, then working student',
        period: ['Mar to Jul 2025', 'Oct 2025 to Jun 2026'],
        chart: {
            value: '40%',
            caption: 'less code after the move from COBOL to Java. One cell is 100 lines.',
            columns: 31,
            pitch: 9,
            gap: 2,
            total: 310,
            from: 310,
            to: 186,
            seconds: 2,
        },
        highlights: [
            'Rewrote ~31K LOC of legacy COBOL health-insurance logic in Java/Quarkus, moving batch flows to chunk-oriented Jakarta Batch and cutting code size by 40%',
            'Built an annotation-driven Java library that maps binary COBOL copybook records to typed Java objects, replacing hand-written parsing code across the codebase',
            'Designed an ID allocation scheme that reserves blocks from database sequences, so parallel batch workers never contend on per-record sequence access',
        ],
    },
    {
        company: 'CHECK24',
        role: 'Software Engineer',
        type: 'Intern',
        period: ['Aug to Sep 2025'],
        chart: {
            value: '~150 ms',
            caption: 'P95 initial response, half of what it was. One cell is 10 ms.',
            columns: 15,
            pitch: 19,
            gap: 3,
            total: 30,
            from: 30,
            to: 15,
            seconds: 1.5,
        },
        highlights: [
            'Moved non-critical provider calls off the request path onto ActiveMQ/JMS, cutting production P95 initial response latency by 50% to ~150ms in a system handling 1.5M events/day',
            'Added Prometheus metrics and Grafana dashboards for async latency, failures, and per-\u2060provider performance',
        ],
    },
    {
        company: '4process',
        role: 'Software Developer',
        type: 'Intern',
        period: ['Jul to Aug 2024'],
        chart: {
            value: '>5,000',
            caption: 'bulk edits validated per second. The grid holds 5,000 and fills in one.',
            columns: 100,
            pitch: 3,
            gap: 1,
            total: 5000,
            from: 0,
            to: 5000,
            seconds: 1,
        },
        highlights: [
            'Built an internal idea database with SAP Fiori Elements to streamline proposal and workflow management',
            'Developed a Java tool for SAP Sales Cloud exporting HTML records to Excel, validating >5K bulk edits per second before applying',
        ],
    },
];

export const stack = [
    {
        label: 'Backend',
        items: ['Go', 'Java', 'Kotlin', 'Quarkus', 'Spring Boot', 'Jakarta Batch', 'ActiveMQ / JMS', 'SQL'],
    },
    {
        label: 'Frontend',
        items: ['TypeScript', 'React', 'Next.js', 'SolidJS', 'Astro', 'Tailwind'],
    },
    {
        label: 'Infrastructure',
        items: [
            'Docker',
            'Linux',
            'GitHub Actions',
            'Cloudflare Workers',
            'PostgreSQL',
            'ClickHouse',
            'Prometheus',
            'Grafana',
        ],
    },
    {
        label: 'Self-Hosted',
        items: ['NixOS', 'Proxmox', 'Traefik', 'WireGuard', 'Ansible'],
    },
];

export const languages = [
    { label: 'German', level: 'Native' },
    { label: 'English', level: 'C1' },
    { label: 'Latin', level: 'Latinum' },
];
