import { readingOf } from './data';
import { clockOf, readingAfter } from './flight';
import { boxOf, type Box } from './places';

type Point = { x: number; y: number };

/** Where a picture is right now, the column of the rope that holds it, and how much of its key can be seen. */
type Hangs = { box: Box; rope: { x: number }; shown: number };

type Does = (id: string, at?: Point) => void;

/** How much of the flight an arrow key goes, and a page key, as shares of a hundred. */
const STEPS = new Map([
    ['ArrowLeft', -1],
    ['ArrowDown', -1],
    ['ArrowRight', 1],
    ['ArrowUp', 1],
    ['PageDown', -10],
    ['PageUp', 10],
    ['Home', -100],
    ['End', 100],
]);

/** The keys that hang below the pictures and the area over each picture, which does the same. */
export function createKeys(does: Does, sweeps: (id: string) => boolean) {
    const keys = [...document.querySelectorAll<HTMLElement>('[data-operate]')].map((el) => ({
        el,
        id: el.dataset.operate ?? '',
        key: el.querySelector<HTMLElement>('[data-operate-key]'),
        says: el.querySelector<HTMLElement>('[data-says]'),
    }));

    const places = new Map<string, Hangs>();
    const status = document.querySelector<HTMLElement>('[data-operate-status]');

    for (const { el, id, key, says } of keys) {
        const isOnKey = (target: EventTarget | null) => target instanceof Node && (key?.contains(target) ?? false);

        if (el.getAttribute('role') !== 'slider') {
            el.addEventListener('click', ({ clientX: x, clientY: y, detail, target }) =>
                does(id, detail && !isOnKey(target) ? { x, y } : undefined),
            );

            // Only a mouse, because a finger that moves scrolls the page.
            el.addEventListener('pointermove', ({ buttons, clientX: x, clientY: y, pointerType, target }) => {
                if (buttons && pointerType === 'mouse' && sweeps(id) && !isOnKey(target)) does(id, { x, y });
            });

            continue;
        }

        let start: Point = { x: 0, y: 0 };

        const goTo = (share: number) => {
            const { box } = places.get(id) ?? {};

            if (!box) return;

            const at = Math.min(1, Math.max(0, share));
            const { altitude, time } = readingAfter(at, 0.5 / box.width);
            const reading = readingOf(altitude, clockOf(time).slice(0, 5));
            el.setAttribute('aria-valuenow', String(Math.round(at * 100)));
            el.setAttribute('aria-valuetext', reading);

            if (says) says.textContent = reading;

            does(id, { x: box.x + at * box.width, y: box.y });
        };

        const follow = ({ clientX }: PointerEvent) => {
            const { box } = places.get(id) ?? {};

            if (box) goTo((clientX - box.x) / box.width);
        };

        el.addEventListener('pointerdown', (e) => {
            if (e.button || isOnKey(e.target)) return;

            el.setPointerCapture(e.pointerId);

            start = { x: e.clientX, y: e.clientY };

            if (e.pointerType !== 'touch') follow(e);
        });

        for (const type of ['pointermove', 'pointerup'] as const) {
            el.addEventListener(type, (e) => {
                // A finger that goes up or down is about to scroll the page.
                const isScroll =
                    e.pointerType === 'touch' && Math.abs(e.clientY - start.y) > Math.abs(e.clientX - start.x);

                if (el.hasPointerCapture(e.pointerId) && !isScroll) follow(e);
            });
        }

        el.addEventListener('keydown', (e) => {
            const step = STEPS.get(e.key);

            if (step === undefined) return;

            e.preventDefault();
            goTo((Number(el.getAttribute('aria-valuenow')) + step) / 100);
        });
    }

    return {
        ids: keys.map(({ id }) => id),
        /** The room that a key and its piece of rope take below a picture, in CSS pixels. */
        roomFor: (id: string, rope: number) => {
            const key = keys.find((entry) => entry.id === id)?.key;

            return rope + (key ? boxOf(key).height : 0);
        },
        /** Hangs each key where its picture is, and takes away those of all others. */
        hang: (all: Map<string, Hangs>, rope: number, isBusy: (id: string) => boolean) => {
            for (const { el, id, key } of keys) {
                const hangs = all.get(id);
                const wasBusy = el.hasAttribute('data-busy');
                const busy = hangs !== undefined && isBusy(id);
                el.toggleAttribute('data-live', hangs !== undefined);
                el.toggleAttribute('data-busy', busy);

                if (status && busy !== wasBusy) status.textContent = busy ? '' : (el.dataset.ends ?? '');

                if (!hangs || !key) continue;

                const { box } = hangs;
                places.set(id, hangs);
                el.style.opacity = hangs.shown < 1 ? hangs.shown.toFixed(3) : '';
                el.style.width = `${box.width}px`;
                el.style.height = `${box.height + rope + boxOf(key).height}px`;
                el.style.transform = `translate(${Math.round(box.x)}px, ${Math.round(box.y)}px)`;
                key.style.setProperty('--hangs', `${hangs.rope.x - box.x}px`);
            }
        },
    };
}
