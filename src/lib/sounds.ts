import { hear } from './world';

const OFF_KEY = 'sounds';

const LOUDNESS = 0.07;

/** Only what somebody has just set off can be heard, within so many milliseconds, and nothing that happens by itself. */
const ANSWERS_WITHIN = 3500;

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

let touchedAt = -Infinity;

const touched = () => (touchedAt = performance.now());

/** Swells in no time and dies away, for whatever it is put on. */
const fade = (audio: AudioContext, from: AudioNode, at: number, lasts: number, loud: number) => {
    const gain = audio.createGain();
    gain.gain.setValueAtTime(loud * LOUDNESS, at);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + lasts);
    from.connect(gain).connect(audio.destination);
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
    wreck: (audio) => {
        noise(audio, { from: 5000, to: 80, lasts: 1.1, loud: 3 });
        tone(audio, { from: 110, to: 35, lasts: 0.9, loud: 1.1 });
    },
} satisfies Record<string, (audio: AudioContext, step: number) => void>;

type Sound = keyof typeof SOUNDS;

/** They follow each other faster than that. */
const IN_A_ROW = new Set<Sound>(['tick', 'clunk', 'note']);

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
        (audio) => !isOff && performance.now() - now < LATEST && SOUNDS[sound](audio, step),
        () => {},
    );
};

/** What goes down under a finger. Links only lead somewhere else and stay silent. */
const KEYS = 'button, summary, .sign, [data-demo] canvas';

/** They have a sound of their own. */
const SPEAK = '[data-copy-email], [data-sounds], [data-tethered]';

/** The page answers whoever touches it. `toggle` turns that off and stays off on the next visit. */
export const letSound = (toggle: HTMLButtonElement) => {
    for (const type of ['pointerdown', 'pointerup', 'keydown'])
        window.addEventListener(type, touched, { capture: true });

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
