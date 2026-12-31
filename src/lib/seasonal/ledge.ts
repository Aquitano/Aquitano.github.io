import { EASE_OUT_STRONG, fadeOutOnAbort } from './stage';

type LedgeToy = {
    label: string;
    toy: HTMLElement;
    note: string;
    still: boolean;
    onLoad: boolean;
    onPress: () => void;
};

/** Stands a toy on the meadow in the hero that can be pressed once. Returns false when the page has no ledge. */
export function placeOnLedge(signal: AbortSignal, { label, toy, note, still, onLoad, onPress }: LedgeToy) {
    const ledge = document.querySelector<HTMLElement>('[data-hero-ledge]');

    if (!ledge) return false;

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'transition-transform duration-150 ease-out active:scale-96';
    button.setAttribute('aria-label', label);
    Object.assign(button.style, {
        position: 'absolute',
        bottom: '0',
        left: '0',
        cursor: 'pointer',
    });
    button.append(toy);

    const status = document.createElement('span');
    status.setAttribute('role', 'status');
    status.className = 'bg-deep text-sm font-bold';
    Object.assign(status.style, {
        position: 'absolute',
        whiteSpace: 'nowrap',
        bottom: 'calc(26 * var(--cell))',
        left: '0',
    });

    ledge.append(button, status);
    fadeOutOnAbort(signal, button, status);

    button.animate(
        [still ? { opacity: 0 } : { opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
        {
            duration: 600,
            delay: onLoad ? 1200 : 0,
            easing: EASE_OUT_STRONG,
            fill: 'backwards',
        },
    );

    if (!still) {
        const lift = toy.animate([{ translate: '0 0' }, { translate: '0 -2px' }], {
            duration: 150,
            easing: EASE_OUT_STRONG,
            fill: 'both',
        });

        lift.pause();

        const hover = (rate: number) => () => {
            lift.updatePlaybackRate(rate);
            lift.play();
        };

        button.addEventListener('pointerenter', hover(1), { signal });
        button.addEventListener('pointerleave', hover(-1), { signal });
    }

    const noteIn = still ? { opacity: 0 } : { opacity: 0, transform: 'translateY(8px)' };

    button.addEventListener(
        'click',
        () => {
            // aria-disabled rather than disabled, which would drop keyboard focus to the page.
            button.setAttribute('aria-disabled', 'true');
            button.style.cursor = 'default';
            onPress();
            status.textContent = note;
            status.style.padding = '0.35rem 0.6rem';
            status.animate([noteIn, { opacity: 1, transform: 'none' }], {
                duration: still ? 200 : 600,
                delay: 150,
                easing: EASE_OUT_STRONG,
                fill: 'backwards',
            });
        },
        { once: true, signal },
    );

    return true;
}
