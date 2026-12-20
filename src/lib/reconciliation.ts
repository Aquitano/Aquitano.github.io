export const reconciliationRules = [
    {
        id: 'steps',
        label: 'Steps',
        result: 'Keep unique intervals.',
        policy: 'Google Health wins overlaps. Keep the remaining Withings intervals.',
        axis: ['Earlier interval', 'Later interval'],
        tracks: [
            {
                provider: 'Google Health',
                segments: [{ start: 1, span: 8, kept: true, context: 'Earlier interval and overlap' }],
            },
            {
                provider: 'Withings',
                segments: [
                    { start: 4, span: 5, kept: false, context: 'Overlap with Google Health' },
                    { start: 10, span: 3, kept: true, context: 'Later interval' },
                ],
            },
        ],
    },
    {
        id: 'sleep',
        label: 'Sleep',
        result: 'Keep the night and nap.',
        policy: 'Withings ranks first. Keep all its sessions for the same UTC start date.',
        axis: ['Night session', 'Nap · same UTC start date'],
        tracks: [
            {
                provider: 'Google Health',
                segments: [{ start: 1, span: 7, kept: false, context: 'Night session' }],
            },
            {
                provider: 'Withings',
                segments: [
                    { start: 1, span: 7, kept: true, context: 'Night session' },
                    { start: 10, span: 3, kept: true, context: 'Nap' },
                ],
            },
        ],
    },
    {
        id: 'heart',
        label: 'Heart rate',
        result: 'Rank by context.',
        policy: 'Google Health normally ranks first. Withings ranks first during sleep.',
        axis: ['Normal context', 'Sleep context'],
        tracks: [
            {
                provider: 'Google Health',
                segments: [
                    { start: 1, span: 5, kept: true, context: 'Normal context' },
                    { start: 8, span: 5, kept: false, context: 'Sleep context' },
                ],
            },
            {
                provider: 'Withings',
                segments: [
                    { start: 1, span: 5, kept: false, context: 'Normal context' },
                    { start: 8, span: 5, kept: true, context: 'Sleep context' },
                ],
            },
        ],
    },
];
