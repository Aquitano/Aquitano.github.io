import { gsap, ScrollTrigger, offscreen, prefersReducedMotion, supportsHover } from './gsap';
import { scrollToTarget } from './lenis';
import { runAsTasks } from './tasks';

const STICKY_TOP = 88;

const CASCADE = 14;

const VIEWPORT_MARGIN = 16;

const HOLD_MS = 600;

const naturalTop = (el: HTMLElement) => {
    el.style.position = 'static';
    const top = el.getBoundingClientRect().top + window.scrollY;
    el.style.position = '';

    return top;
};

const isTyping = (el: Element | null) =>
    el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

const isShortcutKey = (e: KeyboardEvent) =>
    e.key === '?' || e.key === 'j' || e.key === 'k' || e.key === 'g' || (e.key === 'G' && e.shiftKey);

const shortcutsDisabled = () => {
    try {
        return localStorage.getItem('kbd-shortcuts') === 'off';
    } catch {
        return false;
    }
};

const scheduleIdle = (fn: () => void) => {
    if ('requestIdleCallback' in window) {
        const id = window.requestIdleCallback(fn, { timeout: 1500 });

        return () => window.cancelIdleCallback(id);
    }

    const id = setTimeout(fn, 0);

    return () => clearTimeout(id);
};

const initHero = () => {
    const root = document.querySelector<HTMLElement>('[data-hero]');

    if (!root || prefersReducedMotion()) return;

    const bg = root.querySelector<HTMLElement>('.hero-bg');

    if (bg && supportsHover()) {
        let mx = 50;
        let my = 32;
        let queued = false;

        const apply = () => {
            queued = false;
            bg.style.setProperty('--mx', `${mx}%`);
            bg.style.setProperty('--my', `${my}%`);
        };

        root.addEventListener(
            'pointermove',
            (e) => {
                const r = root.getBoundingClientRect();
                mx = ((e.clientX - r.left) / r.width) * 100;
                my = ((e.clientY - r.top) / r.height) * 100;

                if (!queued) {
                    queued = true;
                    requestAnimationFrame(apply);
                }
            },
            { passive: true },
        );
    }

    const scrub = { trigger: root, start: 'top top', end: 'bottom top', scrub: true };
    gsap.to('[data-hero-parallax]', { y: 28, ease: 'none', scrollTrigger: scrub });
    gsap.to('[data-hero-dim]', { autoAlpha: 0.4, ease: 'none', scrollTrigger: scrub });
};

const initMagnetic = () => {
    if (!supportsHover() || prefersReducedMotion()) return;

    for (const el of document.querySelectorAll<HTMLElement>('[data-magnetic]')) {
        const strength = Number(el.dataset.strength) || 0.35;
        const xTo = gsap.quickTo(el, 'x', { duration: 0.5, ease: 'power3.out' });
        const yTo = gsap.quickTo(el, 'y', { duration: 0.5, ease: 'power3.out' });

        const scaleTo = (scale: number) => gsap.to(el, { scale, duration: 0.5, ease: 'power3.out', overwrite: 'auto' });

        el.addEventListener('mouseenter', () => scaleTo(1.04));
        el.addEventListener('mousemove', (e) => {
            const rect = el.getBoundingClientRect();
            xTo((e.clientX - (rect.left + rect.width / 2)) * strength);
            yTo((e.clientY - (rect.top + rect.height / 2)) * strength);
        });
        el.addEventListener('mouseleave', () => {
            xTo(0);
            yTo(0);
            scaleTo(1);
        });
    }
};

const initFocusAreas = () => {
    const root = document.querySelector<HTMLElement>('[data-focus]');

    if (!root || prefersReducedMotion()) return;

    const rows = gsap.utils.toArray<HTMLElement>('[data-kw-row]');
    rows.forEach((row, i) => {
        gsap.fromTo(
            row,
            { xPercent: i % 2 ? -7 : 0 },
            {
                xPercent: i % 2 ? 0 : -7,
                ease: 'none',
                scrollTrigger: { trigger: root, start: 'top bottom', end: 'bottom top', scrub: true },
            },
        );
    });
};

const initManifesto = () => {
    if (prefersReducedMotion()) return;

    offscreen(gsap.utils.toArray<HTMLElement>('[data-stat]')).forEach((cell, i) => {
        const tl = gsap.timeline({
            delay: i * 0.08,
            scrollTrigger: { trigger: cell, start: 'top 88%', once: true },
        });

        tl.from(cell.children, { opacity: 0, y: 32 });

        const counter = cell.querySelector<HTMLElement>('[data-count]');

        if (!counter) return;
        const count = { value: 0 };
        tl.to(
            count,
            {
                value: Number(counter.dataset.count),
                duration: 1.4,
                ease: 'power2.out',
                onUpdate: () => {
                    counter.textContent = String(Math.round(count.value)).padStart(2, '0');
                },
            },
            0,
        );
    });

    const manifesto = document.querySelector<HTMLElement>('[data-manifesto]');

    if (!manifesto) return;

    // Split only when the paragraph comes close, so the minimap measures whole lines before that.
    ScrollTrigger.create({
        trigger: manifesto,
        start: 'top 95%',
        once: true,
        onEnter: () => {
            const words = manifesto.innerText.split(' ').map((word) => {
                const span = document.createElement('span');
                span.textContent = word;

                return span;
            });

            manifesto.replaceChildren(...words.flatMap((word) => [word, ' ']));
            gsap.from(words, {
                opacity: 0.4,
                stagger: 0.04,
                ease: 'none',
                scrollTrigger: { trigger: manifesto, start: 'top 78%', end: 'bottom 45%', scrub: true },
            });
        },
    });
};

const initExperience = () => {
    const root = document.querySelector<HTMLElement>('[data-experience]');

    if (!root || prefersReducedMotion()) return;

    for (const row of offscreen(gsap.utils.toArray<HTMLElement>('[data-row]'))) {
        gsap.from(row, {
            opacity: 0,
            y: 32,
            duration: 0.9,
            scrollTrigger: { trigger: row, start: 'top 88%', once: true },
        });
    }
};

const initProjects = () => {
    const root = document.querySelector<HTMLElement>('[data-projects]');

    if (!root) return;

    const wrappers = gsap.utils.toArray<HTMLElement>('[data-card-wrapper]');

    // Measured in svh so mobile toolbars collapsing mid-scroll don't move cards that are already stuck.
    const viewport = document.createElement('div');
    viewport.style.cssText = 'position:fixed;top:0;height:100svh;width:0;visibility:hidden;pointer-events:none';
    document.body.append(viewport);

    // If any card is taller than the space below its offset, its links would stick below the fold,
    // so the whole stack scrolls as a plain list instead.
    const placeCards = () => {
        const viewportHeight = viewport.offsetHeight;

        const fits = wrappers.every(
            (w, i) => STICKY_TOP + i * CASCADE + w.offsetHeight + VIEWPORT_MARGIN <= viewportHeight,
        );

        wrappers.forEach((w, i) => {
            const nextTop = fits ? `${STICKY_TOP + i * CASCADE}px` : 'auto';

            if (w.style.top !== nextTop) w.style.top = nextTop;
        });
    };

    let observedWidth = root.clientWidth;
    let observedHeight = root.clientHeight;
    placeCards();
    window.addEventListener('resize', placeCards);
    new ResizeObserver(() => {
        const width = root.clientWidth;
        const height = root.clientHeight;

        if (width === observedWidth && height === observedHeight) return;
        observedWidth = width;
        observedHeight = height;
        placeCards();
        ScrollTrigger.refresh();
    }).observe(root);

    // Returning to the tab re-focuses the last element; that is not a reason to scroll.
    let focusedAtBlur: Element | null = null;
    window.addEventListener('blur', () => {
        focusedAtBlur = document.activeElement;
    });

    // Chrome carries a keyboard scroll that is still animating (PageDown, then a quick Tab) on past any
    // programmatic jump, so the focused card is held in place for a moment or until the next input.
    let heldCard: HTMLElement | null = null;
    let holdUntil = 0;

    const holdCard = () => {
        if (!heldCard || heldCard.style.top === 'auto' || performance.now() > holdUntil) {
            heldCard = null;

            return;
        }

        scrollToTarget(naturalTop(heldCard) - parseFloat(heldCard.style.top), { immediate: true });
    };

    window.addEventListener('scroll', holdCard, { passive: true });

    for (const type of ['keydown', 'wheel', 'pointerdown']) {
        window.addEventListener(
            type,
            () => {
                heldCard = null;
            },
            { capture: true, passive: true },
        );
    }

    root.addEventListener('focusin', (e) => {
        const restored = e.target === focusedAtBlur;
        focusedAtBlur = null;

        if (restored || !(e.target instanceof HTMLElement) || !e.target.matches(':focus-visible')) return;
        const wrapper = e.target.closest<HTMLElement>('[data-card-wrapper]');

        if (!wrapper || wrapper === e.target || wrapper.style.top === 'auto') return;
        heldCard = wrapper;
        holdUntil = performance.now() + HOLD_MS;
        holdCard();
    });

    if (supportsHover() && !prefersReducedMotion()) {
        for (const [i, card] of [...root.querySelectorAll<HTMLElement>('[data-card]')].entries()) {
            const chip = card.querySelector<HTMLElement>('[data-card-chip]');
            const next = wrappers[i + 1];

            if (!chip) continue;
            gsap.set(chip, { xPercent: -50, yPercent: -140, autoAlpha: 0, scale: 0.6 });
            const xTo = gsap.quickTo(chip, 'x', { duration: 0.35, ease: 'power3.out' });
            const yTo = gsap.quickTo(chip, 'y', { duration: 0.35, ease: 'power3.out' });

            // Keep the chip inside the card, which clips it.
            const chipAt = (e: MouseEvent) => {
                const rect = card.getBoundingClientRect();
                const half = chip.offsetWidth / 2 + 12;

                return {
                    x: gsap.utils.clamp(half, rect.width - half, e.clientX - rect.left),
                    y: Math.max(chip.offsetHeight * 1.4 + 12, e.clientY - rect.top),
                };
            };

            const place = (e: MouseEvent) => {
                const { x, y } = chipAt(e);
                xTo(x);
                yTo(y);
            };

            // A card stacked behind the next one only shows a thin strip, which would clip the chip to a sliver.
            const stacked = () =>
                !!next && next.getBoundingClientRect().top < card.getBoundingClientRect().top + chip.offsetHeight * 2;

            let hovered = false;
            let overFooter = false;
            let shown = false;

            const sync = () => {
                const visible = hovered && !overFooter && !stacked();

                if (visible === shown) return;
                shown = visible;

                if (visible) {
                    gsap.to(chip, { autoAlpha: 1, scale: 1, duration: 0.3, ease: 'back.out(2)', overwrite: true });
                } else {
                    gsap.to(chip, { autoAlpha: 0, scale: 0.6, duration: 0.25, overwrite: true });
                }
            };

            card.addEventListener('mouseenter', (e) => {
                gsap.set(chip, chipAt(e));
                hovered = true;
                sync();
            });
            card.addEventListener('mousemove', place);
            card.addEventListener('mouseleave', () => {
                hovered = false;
                sync();
            });

            // Scrolling under a still pointer can stack or uncover the card without any mouse event.
            window.addEventListener(
                'scroll',
                () => {
                    if (hovered) sync();
                },
                { passive: true },
            );

            const footer = card.querySelector('footer');
            footer?.addEventListener('mouseenter', () => {
                overFooter = true;
                sync();
            });
            footer?.addEventListener('mouseleave', () => {
                overFooter = false;
                sync();
            });
        }
    }

    if (!prefersReducedMotion()) {
        wrappers.forEach((wrapper, i) => {
            if (i === wrappers.length - 1) return;
            const card = wrapper.querySelector('[data-card]');
            const next = wrappers[i + 1];

            const trigger = {
                trigger: next,
                start: 'top bottom',
                end: () => `top ${wrapper.style.top === 'auto' ? '0px' : wrapper.style.top}`,
                scrub: true,
            };

            gsap.to(card, { scale: 0.94, ease: 'none', transformOrigin: 'center top', scrollTrigger: trigger });
            gsap.to(wrapper.querySelector('[data-card-veil]'), {
                opacity: 0.55,
                ease: 'none',
                scrollTrigger: trigger,
            });
        });
    }
};

const initStack = () => {
    const root = document.querySelector<HTMLElement>('[data-stack-section]');
    const items = offscreen(gsap.utils.toArray<HTMLElement>('[data-stack-col] > *'));

    if (root && items.length && !prefersReducedMotion()) {
        gsap.from(items, {
            opacity: 0,
            y: 32,
            stagger: 0.07,
            scrollTrigger: { trigger: root, start: 'top 80%', once: true },
        });
    }
};

const bootMinimap = () => {
    const mq = window.matchMedia('(min-width: 1280px)');

    const load = () => {
        if (!mq.matches) {
            arm();

            return;
        }

        void import('./minimap').then(
            ({ initMinimap }) => initMinimap(),
            () => {},
        );
    };

    const arm = () => {
        if (mq.matches) {
            scheduleIdle(load);

            return;
        }

        const once = () => {
            if (!mq.matches) return;
            mq.removeEventListener('change', once);
            scheduleIdle(load);
        };

        mq.addEventListener('change', once);
    };

    arm();
};

const armKeyboardNav = () => {
    const armedAt = performance.now();
    const hint = document.querySelector<HTMLElement>('[data-kbd-hint]');
    const pendingKeys: KeyboardEvent[] = [];
    let pendingHintClick = false;
    let started = false;
    let cancelIdle: (() => void) | undefined;

    const cleanup = () => {
        cancelIdle?.();
        cancelIdle = undefined;
        window.removeEventListener('keydown', onKeydown);
        hint?.removeEventListener('click', onHintClick);
    };

    const load = async () => {
        if (started) return;
        started = true;
        cancelIdle?.();
        cancelIdle = undefined;

        try {
            const { initKeyboardNav } = await import('./keyboardNav');
            cleanup();
            const revealDelay = Math.max(0, 5000 - (performance.now() - armedAt));
            initKeyboardNav(pendingKeys, pendingHintClick, revealDelay);
        } catch {
            cleanup();
        }
    };

    const onKeydown = (e: KeyboardEvent) => {
        // Escape takes back whatever was pressed while the chunk is still downloading.
        if (e.key === 'Escape') {
            pendingKeys.length = 0;
            pendingHintClick = false;

            return;
        }

        if (e.metaKey || e.ctrlKey || e.altKey || isTyping(document.activeElement)) return;

        if (!isShortcutKey(e) || shortcutsDisabled()) return;

        if (e.key !== 'g') e.preventDefault();
        pendingKeys.push(e);
        void load();
    };

    const onHintClick = () => {
        pendingHintClick = true;
        void load();
    };

    window.addEventListener('keydown', onKeydown);
    hint?.addEventListener('click', onHintClick);

    return () => {
        if (started) return;
        cancelIdle = scheduleIdle(() => {
            void load();
        });
    };
};

const bootKeyboardNav = () => {
    const mq = window.matchMedia('(pointer: fine)');
    const loadWhenIdle = armKeyboardNav();

    // A touch device downloads the chunk on the first shortcut key. With shortcuts off it needs the chunk right away,
    // because that shows the pill, the only way to turn them back on.
    if (mq.matches || shortcutsDisabled()) loadWhenIdle();
    else mq.addEventListener('change', loadWhenIdle, { once: true });
};

export function initHome() {
    // First and at once, so a key pressed right after the page loads is not lost.
    bootKeyboardNav();

    runAsTasks([
        initHero,
        initMagnetic,
        initFocusAreas,
        initManifesto,
        initExperience,
        initProjects,
        initStack,
        bootMinimap,
    ]);
}
