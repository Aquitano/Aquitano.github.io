import type { Box } from './quiet';

type Point = { x: number; y: number };

/** Where a picture is right now, and the column of the rope that holds it. */
type Hangs = { box: Box; rope: { x: number } };

type Does = (id: string, at?: Point) => void;

/** The keys that hang below the pictures and the area over each picture, which does the same. */
export function createKeys(does: Does, sweeps: (id: string) => boolean) {
    const keys = [...document.querySelectorAll<HTMLElement>('[data-operate]')].map((el) => ({
        el,
        id: el.dataset.operate ?? '',
        key: el.querySelector<HTMLElement>('[data-operate-key]'),
    }));

    const status = document.querySelector<HTMLElement>('[data-operate-status]');

    for (const { el, id, key } of keys) {
        const isOnKey = (target: EventTarget | null) => target instanceof Node && (key?.contains(target) ?? false);

        el.addEventListener('click', ({ clientX: x, clientY: y, detail, target }) =>
            does(id, detail && !isOnKey(target) ? { x, y } : undefined),
        );

        // Only a mouse, because a finger that moves scrolls the page.
        el.addEventListener('pointermove', ({ buttons, clientX: x, clientY: y, pointerType, target }) => {
            if (buttons && pointerType === 'mouse' && sweeps(id) && !isOnKey(target)) does(id, { x, y });
        });
    }

    return {
        ids: keys.map(({ id }) => id),
        /** The room that a key and its piece of rope take below a picture, in CSS pixels. */
        roomFor: (id: string, rope: number) => rope + (keys.find((entry) => entry.id === id)?.key?.offsetHeight ?? 0),
        /** Hangs each key where its picture is, and takes away those of all others. */
        hang: (at: (id: string) => Hangs | undefined, rope: number, isBusy: (id: string) => boolean) => {
            for (const { el, id, key } of keys) {
                const hangs = at(id);
                const wasBusy = el.hasAttribute('data-busy');
                const busy = hangs !== undefined && isBusy(id);
                el.toggleAttribute('data-live', hangs !== undefined);
                el.toggleAttribute('data-busy', busy);

                if (status && busy !== wasBusy) status.textContent = busy ? '' : (el.dataset.ends ?? '');

                if (!hangs || !key) continue;

                const { box } = hangs;
                el.style.width = `${box.width}px`;
                el.style.height = `${box.height + rope + key.offsetHeight}px`;
                el.style.transform = `translate(${Math.round(box.x)}px, ${Math.round(box.y)}px)`;
                key.style.setProperty('--hangs', `${hangs.rope.x - box.x}px`);
            }
        },
    };
}
