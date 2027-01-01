import { hear } from './world';

const OFF_KEY = 'sounds';

const LOUDNESS = 0.07;

/** Only what somebody has just set off can be heard, within so many milliseconds, and nothing that happens by itself. */
const ANSWERS_WITHIN = 4000;

/** The same sound again within so many milliseconds is one sound. */
const APART = 40;

/** A browser may take this long to wake up its sound, in milliseconds. */
const LATEST = 250;

type Wave = 'square' | 'triangle' | 'sine';

/** Pitches in hertz, and seconds. */
type Tone = { from: number; to?: number; lasts: number; after?: number; loud?: number; wave?: Wave };

type Noise = { from: number; to: number; lasts: number; after?: number; loud?: number };

let context: AudioContext | undefined;

let hiss: AudioBuffer | undefined;

/** What the sound that is about to begin goes through. */
let wayOut: AudioNode | undefined;

let touchedAt = -Infinity;

const touched = () => (touchedAt = performance.now());

/** Swells in no time and dies away, for whatever it is put on. */
const fade = (audio: AudioContext, from: AudioNode, at: number, lasts: number, loud: number) => {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(loud * LOUDNESS, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + lasts);
    from.connect(gain).connect(wayOut ?? audio.destination);
};

const tone = (audio: AudioContext, { from, to = from, lasts, after = 0, loud = 1, wave = 'square' }: Tone) => {
    const at = audio.currentTime + after;
    const source = audio.createOscillator();
    source.type = wave;
    source.frequency.setValueAtTime(from, at);
    source.frequency.exponentialRampToValueAtTime(to, at + lasts);
    fade(audio, source, at, lasts, loud);
    source.start(at);
    source.stop(at + lasts);
};

/** A second of noise as coarse as the pixels. */
const createHiss = (audio: AudioContext) => {
    const buffer = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
    const samples = buffer.getChannelData(0);

    for (let i = 0; i < samples.length; i++) samples[i] = i % 5 ? samples[i - 1] : Math.random() * 2 - 1;

    return buffer;
};

const noise = (audio: AudioContext, { from, to, lasts, after = 0, loud = 1 }: Noise) => {
    const at = audio.currentTime + after;
    const source = audio.createBufferSource();
    const filter = audio.createBiquadFilter();
    source.buffer = hiss ??= createHiss(audio);
    source.loop = true;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + lasts);
    source.connect(filter);
    fade(audio, filter, at, lasts, loud);
    source.start(at, Math.random());
    source.stop(at + lasts);
};

/** Semitones up to each of the sounds that come in a row, over and over an octave higher. */
const STEPS = [0, 2, 4, 7, 9];

/** Fmaj7 and Em7, two beats of 0.6 seconds each, with the second half of each beat a little late */
const TRACK = {
    chords: [
        { after: 0, lasts: 1.5, chord: [174.6, 220, 261.6, 329.6] },
        { after: 1.2, lasts: 1.5, chord: [164.8, 196, 246.9, 293.7] },
    ],
    melody: [
        { after: 0.38, from: 659.3 },
        { after: 0.6, from: 587.3 },
        { after: 0.98, from: 493.9 },
        { after: 1.58, from: 392 },
        { after: 1.8, from: 493.9 },
    ],
    kicks: [0, 0.98, 1.2],
    snares: [0.6, 1.8],
    hats: [0.38, 0.98, 1.58, 2.18],
};

/** What each of them is made of. `step` counts the ones that come in a row. */
const SOUNDS = {
    key: (audio) => {
        tone(audio, { from: 340, to: 190, lasts: 0.045, loud: 0.7 });
        noise(audio, { from: 5000, to: 1500, lasts: 0.02, loud: 0.5 });
    },
    crack: (audio) => {
        noise(audio, { from: 7000, to: 900, lasts: 0.07, loud: 2.4 });
        noise(audio, { from: 4000, to: 600, lasts: 0.06, after: 0.06, loud: 1.4 });
        tone(audio, { from: 170, to: 60, lasts: 0.09, loud: 1.2 });
    },
    collapse: (audio) => {
        noise(audio, { from: 6000, to: 700, lasts: 0.09, loud: 2.4 });
        tone(audio, { from: 420, to: 70, lasts: 0.5, after: 0.04, loud: 0.6 });
    },
    type: (audio) => {
        const at = 700 + Math.random() * 500;
        tone(audio, { from: at, to: at / 2, lasts: 0.02, loud: 0.45 });
        noise(audio, { from: 5000, to: 2500, lasts: 0.012, loud: 0.5 });
    },
    toss: (audio, step) => {
        const at = 260 * 2 ** (STEPS[step % STEPS.length] / 12);
        tone(audio, { from: at, to: at * 2, lasts: 0.1, loud: 0.6 });
    },
    note: (audio, step) => {
        const up = STEPS[step % STEPS.length] + 12 * Math.floor(step / STEPS.length);
        tone(audio, { from: 220 * 2 ** (up / 12), lasts: 0.22, loud: 0.8, wave: 'triangle' });
        tone(audio, { from: 440 * 2 ** (up / 12), lasts: 0.05, loud: 0.3 });
    },
    clunk: (audio, step) => {
        tone(audio, { from: 240 - step * 25 + Math.random() * 40, to: 90, lasts: 0.07, loud: 0.9 });
        noise(audio, { from: 2500, to: 500, lasts: 0.03, loud: 0.8 });
    },
    tick: (audio, step) => {
        const up = STEPS[step % STEPS.length] + 12 * Math.floor(step / STEPS.length);
        tone(audio, { from: 330 * 2 ** (up / 12), lasts: 0.06, loud: 0.7 });
    },
    bell: (audio) => {
        for (const [part, loud] of [
            [1, 1.6],
            [2.76, 0.6],
            [5.4, 0.25],
        ])
            tone(audio, { from: 440 * part, lasts: 1.7 / Math.sqrt(part), loud, wave: 'sine' });
    },
    splash: (audio) => {
        noise(audio, { from: 900, to: 3200, lasts: 0.22, loud: 1.1 });
        tone(audio, { from: 260, to: 720, lasts: 0.09, after: 0.05, loud: 0.7, wave: 'sine' });
    },
    hoot: (audio) => {
        for (const after of [0, 0.24]) tone(audio, { from: 196, lasts: 0.2, after, loud: 0.9, wave: 'triangle' });
    },
    birds: (audio) => {
        for (const after of [0, 0.09, 0.2]) tone(audio, { from: 1900, to: 2700, lasts: 0.05, after, loud: 0.3 });
    },
    rocket: (audio) => {
        noise(audio, { from: 700, to: 4500, lasts: 0.5, loud: 0.8 });
        tone(audio, { from: 300, to: 1300, lasts: 0.5, loud: 0.25 });
    },
    launch: (audio) => {
        noise(audio, { from: 300, to: 2600, lasts: 0.7, loud: 1.1 });
        tone(audio, { from: 150, to: 620, lasts: 0.7, loud: 0.35, wave: 'triangle' });
    },
    bang: (audio) => {
        noise(audio, { from: 2600, to: 90, lasts: 0.45, loud: 3 });
        tone(audio, { from: 130, to: 40, lasts: 0.25, loud: 1.2, wave: 'triangle' });
    },
    pop: (audio) => {
        noise(audio, { from: 8000, to: 1200, lasts: 0.05, loud: 3 });
        tone(audio, { from: 700, to: 110, lasts: 0.1, loud: 0.8 });
    },
    gust: (audio) => noise(audio, { from: 350, to: 1400, lasts: 0.25, loud: 0.6 }),
    seeds: (audio) => {
        for (const after of [0, 0.04, 0.09]) tone(audio, { from: 1100, to: 800, lasts: 0.02, after, loud: 0.3 });
    },
    copied: (audio) => {
        tone(audio, { from: 988, lasts: 0.07, loud: 0.6 });
        tone(audio, { from: 1319, lasts: 0.24, after: 0.07, loud: 0.6 });
    },
    /** A tile of ice that somebody knocks out */
    knock: (audio, step) => {
        const at = 620 * 2 ** (STEPS[step % STEPS.length] / 12);
        tone(audio, { from: at * 1.5, to: at, lasts: 0.09, loud: 0.9, wave: 'triangle' });
        noise(audio, { from: 7000, to: 2200, lasts: 0.035, loud: 0.9 });
    },
    /** Every tile is back. */
    whole: (audio) => {
        for (const [i, up] of [0, 4, 7, 12].entries())
            tone(audio, { from: 523 * 2 ** (up / 12), lasts: 0.3, after: i * 0.06, loud: 0.6, wave: 'triangle' });
    },
    /** Two beats, at the moments at which the heart grows, and the trace on the monitor */
    pulse: (audio) => {
        tone(audio, { from: 990, lasts: 0.06, loud: 0.35 });

        for (const after of [1, 1.63]) {
            tone(audio, { from: 130, to: 58, lasts: 0.16, after, loud: 1.9, wave: 'triangle' });
            tone(audio, { from: 105, to: 50, lasts: 0.13, after: after + 0.17, loud: 1.3, wave: 'triangle' });
            tone(audio, { from: 990, lasts: 0.06, after, loud: 0.35 });
        }
    },
    /** Four beats of lo-fi, as long as the bars move */
    track: (audio) => {
        for (const { after, lasts, chord } of TRACK.chords)
            for (const from of chord) tone(audio, { from, lasts, after, loud: 0.32, wave: 'triangle' });

        for (const { after, from } of TRACK.melody) tone(audio, { from, lasts: 0.34, after, loud: 0.24 });

        for (const after of TRACK.kicks)
            tone(audio, { from: 150, to: 45, lasts: 0.16, after, loud: 1.2, wave: 'sine' });

        for (const after of TRACK.snares) noise(audio, { from: 3200, to: 900, lasts: 0.11, after, loud: 0.55 });

        for (const after of TRACK.hats) noise(audio, { from: 9000, to: 7000, lasts: 0.025, after, loud: 0.35 });
    },
    /** It rings each time the coin turns its edge to the visitor, and lies still after the last one. */
    coin: (audio) => {
        for (const [i, after] of [0.06, 0.2, 0.35, 0.53, 0.75, 1.07].entries())
            tone(audio, { from: 1568 - i * 60, lasts: 0.1, after, loud: 0.42, wave: 'triangle' });

        tone(audio, { from: 988, lasts: 0.07, after: 1.42, loud: 0.45 });
        tone(audio, { from: 1319, lasts: 0.3, after: 1.49, loud: 0.45 });
    },
    /** Somebody shakes it, it opens, and everything comes out. */
    can: (audio) => {
        for (const after of [0, 0.11, 0.23, 0.34, 0.46, 0.57]) {
            noise(audio, { from: 2600, to: 900, lasts: 0.05, after, loud: 1.1 });
            tone(audio, { from: 260, to: 170, lasts: 0.04, after, loud: 0.3 });
        }

        noise(audio, { from: 8000, to: 1200, lasts: 0.06, after: 0.7, loud: 2.4 });
        noise(audio, { from: 9000, to: 3500, lasts: 1.5, after: 0.72, loud: 1 });
    },
    /** The higher the probe, the higher the sound */
    height: (audio, step) => tone(audio, { from: 220 * 2 ** (step / 6), lasts: 0.07, loud: 0.7, wave: 'triangle' }),
    wreck: (audio) => {
        noise(audio, { from: 5000, to: 80, lasts: 1.1, loud: 3 });
        tone(audio, { from: 110, to: 35, lasts: 0.9, loud: 1.1 });
    },
} satisfies Record<string, (audio: AudioContext, step: number) => void>;

export type Sound = keyof typeof SOUNDS;

/** They follow each other faster than that. */
const IN_A_ROW = new Set<Sound>(['tick', 'clunk', 'note', 'knock']);

/** They take so long that somebody may start one again before it is over, and then the first one stops. */
const LONG = new Set<Sound>(['pulse', 'track', 'coin', 'can']);

const going = new Map<Sound, GainNode>();

const stop = (sound: Sound) => {
    const gain = going.get(sound);
    gain?.gain.setTargetAtTime(0, gain.context.currentTime, 0.01);
    going.delete(sound);
};

const begin = (audio: AudioContext, sound: Sound, step: number) => {
    stop(sound);
    wayOut = undefined;

    if (LONG.has(sound)) {
        const gain = audio.createGain();
        gain.connect(audio.destination);
        going.set(sound, gain);
        wayOut = gain;
    }

    SOUNDS[sound](audio, step);
};

const playedAt = new Map<Sound, number>();

const wasOff = () => {
    try {
        return localStorage.getItem(OFF_KEY) === 'off';
    } catch {
        return false;
    }
};

let isOff = wasOff();

/** The first one has to wait until the browser has woken up its sound. */
const awake = async () => {
    context ??= new AudioContext();

    if (context.state !== 'running') await context.resume();

    return context;
};

export const play = (sound: Sound, step = 0) => {
    const now = performance.now();

    if (now - touchedAt > ANSWERS_WITHIN || isOff) return;

    if (!IN_A_ROW.has(sound) && now - (playedAt.get(sound) ?? -Infinity) < APART) return;

    playedAt.set(sound, now);

    // A browser without sound stays silent.
    awake().then(
        // What has waited for too long would come together with the next one, and by now somebody may have turned it off.
        (audio) => !isOff && performance.now() - now < LATEST && begin(audio, sound, step),
        () => {},
    );
};

/** What goes down under a finger. Links only lead somewhere else and stay silent. */
const KEYS = 'button, summary, .sign, [data-demo] canvas';

/** They have a sound of their own. */
const SPEAK = '[data-copy-email], [data-sounds], [data-tethered], [data-operate]';

/** The page answers whoever touches it. `toggle` turns that off and stays off on the next visit. */
export const letSound = (toggle: HTMLButtonElement) => {
    for (const type of ['pointerdown', 'pointerup', 'keydown'])
        window.addEventListener(type, touched, { capture: true });

    // Whoever drags something keeps touching it.
    window.addEventListener('pointermove', ({ buttons }) => buttons && touched(), { capture: true });

    window.addEventListener('click', ({ target }) => {
        if (target instanceof Element && target.closest(KEYS) && !target.closest(SPEAK)) play('key');
    });

    for (const what of [
        'gust',
        'bell',
        'splash',
        'seeds',
        'rocket',
        'bang',
        'birds',
        'hoot',
        'copied',
        'wreck',
    ] as const)
        hear(what, () => play(what));

    const show = () => (toggle.ariaChecked = String(!isOff));

    toggle.addEventListener('click', () => {
        isOff = !isOff;

        for (const sound of going.keys()) stop(sound);

        try {
            if (isOff) localStorage.setItem(OFF_KEY, 'off');
            else localStorage.removeItem(OFF_KEY);
        } catch {
            /* It is only remembered until the page is closed. */
        }

        show();
        play('copied');
    });

    show();
};
