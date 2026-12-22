import packets from '../data/flight.json';

export type Reading = (typeof packets)[number];

/** The sensor's reading can jump by several degrees between two packets, so the page shows an average. */
const AVERAGED_PACKETS = 10;

/** The packets, with each temperature averaged over the ones around it. */
const records = packets.map((packet, i) => {
    const around = packets.slice(Math.max(0, i - AVERAGED_PACKETS), i + AVERAGED_PACKETS + 1);

    const { time, altitude, pressure } = packet;

    return {
        time,
        altitude,
        pressure,
        temperature: around.reduce((sum, { temperature }) => sum + temperature, 0) / around.length,
    };
});

const FLIGHT_DAY = Date.UTC(2023, 6, 8) / 1000;

const burst = records.reduce((highest, record) => (record.altitude > highest.altitude ? record : highest));

const last = records[records.length - 1];

export const flight = {
    burst: burst.time,
    landing: last.time,
    ceiling: burst.altitude,
    packets: records.length,
    packetsAfterBurst: records.length - 1 - records.indexOf(burst),
};

/** Altitudes in the order the packets came in. */
export const altitudes = records.map(({ altitude }) => altitude);

export const packetAt = (index: number) => records[index];

/** How many packets the probe had sent by a moment of the flight. */
export const packetsBy = (time: number) => records.findLastIndex((record) => record.time <= time) + 1;

const mix = (from: number, to: number, share: number) => from + (to - from) * share;

/** Unix time of a UTC wall clock such as `12:18` or `12:18:14` on the day of the flight. */
const atClock = (clock: string) => {
    const [hours, minutes, seconds = 0] = clock.split(':').map(Number);

    return FLIGHT_DAY + hours * 3600 + minutes * 60 + seconds;
};

/** The UTC wall clock at a Unix time, down to the minute unless told otherwise. */
export const clockOf = (time: number, characters = 5) => new Date(time * 1000).toISOString().slice(11, 11 + characters);

export const inKm = (altitude: number) => `${(altitude / 1000).toFixed(2)} km`;

/** The recorded values at a moment of the flight, interpolated between the two packets around it. */
export function readingAt(time: number): Reading {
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

    return {
        time,
        altitude: mix(from.altitude, to.altitude, share),
        temperature: mix(from.temperature, to.temperature, share),
        pressure: mix(from.pressure, to.pressure, share),
    };
}

type Waypoint = { y: number; time: number };

let waypoints: Waypoint[] = [];

let maxScroll = 1;

/**
 * Pins the page to the flight. Every `[data-utc]` element says when the balloon passes it, and its line is
 * the moment the element's top edge reaches the middle of the screen.
 */
export function measureFlight() {
    const half = window.innerHeight / 2;
    maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);

    waypoints = [...document.querySelectorAll<HTMLElement>('[data-utc]')].map((el) => ({
        y: Math.min(maxScroll, Math.max(0, el.getBoundingClientRect().top + window.scrollY - half)),
        time: atClock(el.dataset.utc ?? ''),
    }));

    if (waypoints.length > 1) waypoints.push({ y: maxScroll, time: flight.landing });
}

/** When the balloon was where the page is at this scroll position. */
export function timeAt(scrollY: number) {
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

/** Altitudes along the whole page at even scroll steps, for drawing the profile. */
export const profile = (steps: number) =>
    Array.from({ length: steps + 1 }, (_, i) => readingAtScroll((i / steps) * maxScroll).altitude);

let cached: { scrollY: number; reading: Reading } | undefined;

/** The reading that belongs to the current scroll position. */
export function currentReading() {
    const { scrollY } = window;

    if (cached?.scrollY !== scrollY) cached = { scrollY, reading: readingAtScroll(scrollY) };

    return cached.reading;
}

export const forgetReading = () => (cached = undefined);

let pointed: number | undefined;

/** Notes the packet a visitor is reading, by its time, so that the profile can show where on the flight it was sent. */
export const pointAt = (time: number | undefined) => (pointed = time);

export const pointedTime = () => pointed;
