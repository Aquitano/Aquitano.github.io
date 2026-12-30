import { track, trackKeyboardNav } from './analytics';
import { pauseScroll, resumeScroll, scrollToTarget, targetScrollY } from './lenis';
import { prefersReducedMotion } from './media';

const HEADER_OFFSET = 88;

const ENABLED_KEY = 'kbd-shortcuts';

const PULSE_KEY = 'kbd-hint-pulsed';

const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ']);

const isTyping = (el: Element | null) =>
    el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

// Land each stop where an anchor jump would: cards at their sticky offset, sections by their scroll margin.
const offsetOf = (el: HTMLElement) => {
    const offset = parseFloat(
        el.hasAttribute('data-card-wrapper') ? el.style.top : getComputedStyle(el).scrollMarginTop,
    );

    return Number.isNaN(offset) ? HEADER_OFFSET : offset;
};

export function initKeyboardNav(pendingKeys: readonly KeyboardEvent[] = [], openOnInit = false, revealDelay = 5000) {
    const dialog = document.querySelector<HTMLDialogElement>('[data-kbd-dialog]');
    const hint = document.querySelector<HTMLElement>('[data-kbd-hint]');
    const stops: HTMLElement[] = [];

    for (const section of document.querySelectorAll<HTMLElement>('[data-minimap]')) {
        stops.push(section);

        for (const card of section.querySelectorAll<HTMLElement>('[data-card-wrapper]')) stops.push(card);
    }

    if (!dialog || !stops.length) return;

    const wrappers = stops.filter((s) => s.hasAttribute('data-card-wrapper'));
    let targets: number[] = [];
    let dirty = true;

    const measure = () => {
        const saved = wrappers.map((w) => w.style.position);

        for (const w of wrappers) w.style.position = 'static';
        const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

        targets = stops.map((el) =>
            Math.max(
                0,
                Math.min(maxScroll, Math.round(el.getBoundingClientRect().top + window.scrollY - offsetOf(el))),
            ),
        );
        wrappers.forEach((w, i) => {
            w.style.position = saved[i];
        });
        dirty = false;
    };

    const ensureMeasured = () => {
        if (dirty) measure();
    };

    const currentIndex = () => {
        ensureMeasured();
        const line = targetScrollY() + 8;
        let idx = 0;
        targets.forEach((t, i) => {
            if (t <= line) idx = i;
        });

        return idx;
    };

    // Clamped stops can share the current scroll position, and stepping back onto one would not move the page.
    const previousIndex = () => {
        ensureMeasured();
        const here = targetScrollY();
        let i = currentIndex() - 1;

        while (i > 0 && Math.abs(targets[i] - here) <= 8) i--;

        return i;
    };

    const goTo = (i: number) => {
        ensureMeasured();
        const j = Math.max(0, Math.min(targets.length - 1, i));
        const stop = stops[j];
        scrollToTarget(targets[j], { immediate: prefersReducedMotion() });

        if (!stop.hasAttribute('tabindex')) stop.setAttribute('tabindex', '-1');
        stop.focus({ preventScroll: true });
    };

    const markDirty = () => {
        dirty = true;
    };

    window.addEventListener('resize', markDirty);
    window.addEventListener('load', markDirty);
    void document.fonts?.ready.then(markDirty);

    const open = () => {
        if (dialog.open) return;
        dialog.showModal();
        pauseScroll();
        trackKeyboardNav('open_help');
    };

    const close = () => {
        if (dialog.open) dialog.close();
    };

    let enabled = true;

    try {
        enabled = localStorage.getItem(ENABLED_KEY) !== 'off';
    } catch {
        /* storage blocked */
    }

    const toggle = dialog.querySelector<HTMLButtonElement>('[data-kbd-toggle]');
    const toggleText = toggle?.querySelector<HTMLElement>('[data-kbd-toggle-text]');

    const renderToggle = () => {
        toggle?.setAttribute('aria-checked', String(enabled));

        if (toggleText) toggleText.textContent = enabled ? 'On' : 'Off';
        // With shortcuts off, the pill is the only way back to this switch, so it renders on narrow viewports too.
        hint?.toggleAttribute('data-off', !enabled);
    };

    renderToggle();
    toggle?.addEventListener('click', () => {
        enabled = !enabled;
        renderToggle();
        track('keyboard_shortcuts_toggled', { enabled });

        try {
            localStorage.setItem(ENABLED_KEY, enabled ? 'on' : 'off');
        } catch {
            /* storage blocked */
        }
    });

    let lastG = 0;

    const handleKeydown = (e: KeyboardEvent) => {
        if (!enabled || e.metaKey || e.ctrlKey || e.altKey || isTyping(document.activeElement)) return;

        if (e.key === '?') {
            e.preventDefault();

            if (dialog.open) close();
            else open();

            return;
        }

        if (dialog.open) return;

        switch (e.key) {
            case 'j':
                e.preventDefault();
                goTo(currentIndex() + 1);
                trackKeyboardNav('next');
                break;
            case 'k':
                e.preventDefault();
                goTo(previousIndex());
                trackKeyboardNav('prev');
                break;
            case 'G':
                if (!e.shiftKey) break;
                e.preventDefault();
                goTo(stops.length - 1);
                trackKeyboardNav('bottom');
                break;
            case 'g':
                if (e.timeStamp - lastG < 500) {
                    goTo(0);
                    trackKeyboardNav('top');
                    lastG = 0;
                } else {
                    lastG = e.timeStamp;
                }

                break;
        }
    };

    window.addEventListener('keydown', handleKeydown);

    dialog.querySelector('[data-kbd-close]')?.addEventListener('click', close);
    dialog.addEventListener('close', resumeScroll);
    // The panel fills the dialog box, so only a backdrop click targets the dialog itself.
    dialog.addEventListener('click', (e) => {
        if (e.target === dialog) close();
    });

    // Lenis stops wheel and touch behind the dialog; keys and the no-Lenis path need their own guard.
    dialog.addEventListener('keydown', (e) => {
        const activatesButton = e.key === ' ' && e.target instanceof HTMLButtonElement;

        if (SCROLL_KEYS.has(e.key) && !activatesButton) e.preventDefault();
    });

    for (const type of ['wheel', 'touchmove']) {
        dialog.addEventListener(type, (e) => e.preventDefault(), { passive: false });
    }

    if (hint) {
        hint.addEventListener('click', () => {
            open();
            hint.classList.remove('is-pulse');
        });

        // Once anything below the hero reaches the bottom strip, the pill would sit over body text.
        const hero = document.querySelector('[data-hero]');

        if (hero) {
            new IntersectionObserver(([entry]) => hint.classList.toggle('is-away', !entry.isIntersecting), {
                rootMargin: '-90% 0px 0px 0px',
            }).observe(hero);
        }

        // Ping once per session.
        let pulsed = false;

        try {
            pulsed = sessionStorage.getItem(PULSE_KEY) === '1';
        } catch {
            /* storage blocked */
        }

        setTimeout(() => {
            hint.classList.add('is-shown');

            if (pulsed) return;

            try {
                sessionStorage.setItem(PULSE_KEY, '1');
            } catch {
                /* storage blocked */
            }

            setTimeout(() => hint.classList.add('is-pulse'), prefersReducedMotion() ? 0 : 520);
        }, revealDelay);
    }

    for (const keyEvent of pendingKeys) handleKeydown(keyEvent);

    if (openOnInit) {
        open();
        hint?.classList.remove('is-pulse');
    }
}
