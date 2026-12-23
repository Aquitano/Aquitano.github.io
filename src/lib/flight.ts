import packets from '../data/flight.json';

type Reading = Pick<(typeof packets)[number], 'time' | 'altitude'>;

const records: Reading[] = packets;

const FLIGHT_DAY = Date.UTC(2023, 6, 8) / 1000;

const burst = records.reduce((highest, record) => (record.altitude > highest.altitude ? record : highest));

const last = records[records.length - 1];

export const flight = {
    burst: burst.time,
    landing: last.time,
    ceiling: burst.altitude,
};

const mix = (from: number, to: number, share: number) => from + (to - from) * share;

/** Unix time of a UTC wall clock such as `12:18` or `12:18:14` on the day of the flight. */
const atClock = (clock: string) => {
    const [hours, minutes, seconds = 0] = clock.split(':').map(Number);

    return FLIGHT_DAY + hours * 3600 + minutes * 60 + seconds;
};

/** The UTC wall clock at a Unix time, down to the second. */
export const clockOf = (time: number) => new Date(time * 1000).toISOString().slice(11, 19);

/** The recorded altitude at a moment of the flight, interpolated between the two packets around it. */
function readingAt(time: number): Reading {
    let low = 0;
    let high = records.length - 1;

    if (time <= records[low].time) return records[low];

    if (time >= records[high].time) return records[high];

    while (high - low > 1) {
        const middle = (low + high) >> 1;

        if (records[middle].time <= time) low = middle;
        else high = middle;
    }

    const from = records[low];
    const to = records[high];
    const share = (time - from.time) / (to.time - from.time);

    return { time, altitude: mix(from.altitude, to.altitude, share) };
}

type Waypoint = { y: number; time: number };

let waypoints: Waypoint[] = [];

/**
 * Pins the page to the flight. Every `[data-utc]` element says when the balloon passes it, and its line is
 * the moment the element's top edge reaches the middle of the screen.
 */
export function measureFlight() {
    const half = window.innerHeight / 2;
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

    waypoints = [...document.querySelectorAll<HTMLElement>('[data-utc]')].map((el) => ({
        y: Math.min(maxScroll, Math.max(0, el.getBoundingClientRect().top + window.scrollY - half)),
        time: atClock(el.dataset.utc ?? ''),
    }));

    if (waypoints.length > 1) waypoints.push({ y: maxScroll, time: flight.landing });
}

/** The recorded height after a share of the whole flight. Close to the burst it is that of the burst. */
export const readingAfter = (share: number, reach: number) => {
    const time = mix(records[0].time, last.time, share);

    return readingAt(Math.abs(time - burst.time) < reach * (last.time - records[0].time) ? burst.time : time);
};

/** When the balloon was where the page is at this scroll position. */
function timeAt(scrollY: number) {
    const next = waypoints.findIndex(({ y }) => y > scrollY);

    if (next <= 0) return (next === 0 ? waypoints[0] : waypoints.at(-1))?.time ?? flight.burst;

    const from = waypoints[next - 1];
    const to = waypoints[next];

    return mix(from.time, to.time, (scrollY - from.y) / (to.y - from.y));
}

export const readingAtScroll = (scrollY: number) => readingAt(timeAt(scrollY));

/** The scroll position at which the page passes a moment of the flight. */
export function scrollAt(time: number) {
    const next = waypoints.findIndex((waypoint) => waypoint.time > time);

    if (next <= 0) return (next === 0 ? waypoints[0] : waypoints.at(-1))?.y ?? 0;

    const from = waypoints[next - 1];
    const to = waypoints[next];

    return mix(from.y, to.y, (time - from.time) / (to.time - from.time));
}

let cached: { scrollY: number; reading: Reading } | undefined;

/** The reading that belongs to the current scroll position. */
export function currentReading() {
    const { scrollY } = window;

    if (cached?.scrollY !== scrollY) cached = { scrollY, reading: readingAtScroll(scrollY) };

    return cached.reading;
}

export const forgetReading = () => (cached = undefined);
