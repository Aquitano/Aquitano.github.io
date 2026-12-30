import { track as trackEvent } from './analytics';
import { scrollToTarget } from './lenis';

type Block = { label: string; top: number; height: number; el: HTMLElement };

type Bar = { x: number; y: number; w: number; h: number; section: number; kind: 'bright' | 'dim' };

type Box = { x: number; y: number; w: number; h: number };

/** Text-bearing elements mirrored into the minimap; outermost match wins */
const CONTENT_SELECTOR = 'h1,h2,h3,h4,p,li,a,button,.kw,.meta';

const LABEL_CLASS =
    'absolute right-[calc(100%+0.625rem)] rounded-sm bg-bg/85 px-1.5 font-mono text-[10px] tracking-[0.14em] whitespace-nowrap uppercase opacity-0 pointer-events-none transition-[opacity,color] duration-200 group-hover:pointer-events-auto group-hover:opacity-100 focus-visible:pointer-events-auto focus-visible:opacity-100';

const LABEL_MIN_GAP = 22;

export function initMinimap() {
    const root = document.querySelector<HTMLElement>('[data-minimap-root]');
    const track = root?.querySelector<HTMLElement>('[data-minimap-track]');
    const labelsHost = root?.querySelector<HTMLElement>('[data-minimap-labels]');
    const canvas = root?.querySelector<HTMLCanvasElement>('[data-minimap-canvas]');
    const indicator = root?.querySelector<HTMLElement>('[data-minimap-indicator]');

    if (!root || !track || !labelsHost || !canvas || !indicator) return;
    const ctx = canvas.getContext('2d');

    if (!ctx) return;

    let raf = 0;
    let blocks: Block[] = [];
    let bars: Bar[] = [];
    let boxes: Box[] = [];
    let labels: HTMLButtonElement[] = [];
    let pageWidth = 1;
    let pageHeight = 1;
    let trackHeight = 0;
    let activeIdx = -1;

    const draw = () => {
        const dpr = window.devicePixelRatio || 1;
        const cw = track.clientWidth;
        const ch = track.clientHeight;
        canvas.width = cw * dpr;
        canvas.height = ch * dpr;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.scale(dpr, dpr);
        ctx.clearRect(0, 0, cw, ch);

        const sx = (cw - 6) / pageWidth;
        const sy = ch / pageHeight;

        for (const box of boxes) {
            const x = 3 + box.x * sx;
            const y = box.y * sy;
            ctx.fillStyle = 'rgba(233, 233, 228, 0.04)';
            ctx.fillRect(x, y, box.w * sx, box.h * sy);
            ctx.strokeStyle = 'rgba(233, 233, 228, 0.14)';
            ctx.lineWidth = 0.75;
            ctx.strokeRect(x, y, box.w * sx, box.h * sy);
        }

        for (const bar of bars) {
            const isActive = bar.section === activeIdx;
            ctx.fillStyle =
                bar.kind === 'bright'
                    ? `rgba(233, 233, 228, ${isActive ? 0.55 : 0.32})`
                    : `rgba(233, 233, 228, ${isActive ? 0.2 : 0.12})`;
            const h = Math.max(0.75, bar.h * sy - 1);
            ctx.fillRect(3 + bar.x * sx, bar.y * sy, bar.w * sx, h);
        }
    };

    const setActiveLabels = () => {
        labels.forEach((btn, i) => {
            const on = i === activeIdx;
            btn.classList.toggle('text-fg', on);
            btn.classList.toggle('text-muted', !on);
            btn.classList.toggle('hover:text-fg', !on);
        });
    };

    const sync = () => {
        const scale = track.clientHeight / document.documentElement.scrollHeight;
        indicator.style.height = `${window.innerHeight * scale}px`;
        indicator.style.transform = `translateY(${window.scrollY * scale}px)`;

        const center = window.scrollY + window.innerHeight / 2;
        let idx = 0;

        for (const [i, b] of blocks.entries()) {
            if (b.top <= center) idx = i;
        }

        if (idx !== activeIdx) {
            activeIdx = idx;
            setActiveLabels();
            draw();
        }
    };

    const onScroll = () => {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(sync);
    };

    const buildLabels = () => {
        const scale = track.clientHeight > 0 ? track.clientHeight / pageHeight : 0;
        labelsHost.replaceChildren();
        let prevTop = -Infinity;
        labels = blocks.map((block) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = LABEL_CLASS;
            btn.textContent = block.label;
            btn.setAttribute('aria-label', `Scroll to ${block.label}`);
            const top = Math.max(block.top * scale, prevTop + LABEL_MIN_GAP);
            prevTop = top;
            btn.style.top = `${top}px`;
            btn.addEventListener('click', () => {
                scrollToTarget(block.el);
                trackEvent('minimap_used', { action: 'label_click', section: block.label });

                if (!block.el.hasAttribute('tabindex')) block.el.setAttribute('tabindex', '-1');
                block.el.focus({ preventScroll: true });
            });
            labelsHost.appendChild(btn);

            return btn;
        });
        setActiveLabels();
    };

    const measure = () => {
        const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-minimap]'));
        const stickyWrappers = Array.from(document.querySelectorAll<HTMLElement>('[data-card-wrapper]'));
        const scrollY = window.scrollY;

        // A stuck card reports where it is pinned on screen, not where it sits in the page.
        for (const wrapper of stickyWrappers) wrapper.style.position = 'static';

        pageWidth = document.documentElement.clientWidth;
        pageHeight = document.documentElement.scrollHeight;
        trackHeight = track.clientHeight;

        const nextBlocks: Block[] = [];
        const nextBars: Bar[] = [];
        const nextBoxes: Box[] = [];

        sections.forEach((sectionEl, i) => {
            const rect = sectionEl.getBoundingClientRect();
            nextBlocks.push({
                label: sectionEl.dataset.minimap ?? '',
                top: rect.top + scrollY + parseFloat(getComputedStyle(sectionEl).paddingTop),
                height: rect.height,
                el: sectionEl,
            });

            for (const card of sectionEl.querySelectorAll<HTMLElement>('[data-card]')) {
                const r = card.getBoundingClientRect();
                nextBoxes.push({ x: Math.max(0, r.left), y: r.top + scrollY, w: r.width, h: r.height });
            }

            for (const el of sectionEl.querySelectorAll<HTMLElement>(CONTENT_SELECTOR)) {
                const ancestor = el.parentElement?.closest(CONTENT_SELECTOR);

                if (ancestor && sectionEl.contains(ancestor)) continue;

                if (!(el.checkVisibility?.() ?? true)) continue;

                const range = document.createRange();
                range.selectNodeContents(el);

                for (const r of range.getClientRects()) {
                    if (r.width < 12 || r.height < 8) continue;
                    const x = Math.max(0, r.left);
                    nextBars.push({
                        x,
                        y: r.top + scrollY,
                        w: Math.min(r.width, pageWidth - x),
                        h: r.height,
                        section: i,
                        kind: r.height >= 40 ? 'bright' : 'dim',
                    });
                }
            }
        });

        for (const wrapper of stickyWrappers) wrapper.style.position = '';

        blocks = nextBlocks;
        bars = nextBars;
        boxes = nextBoxes;
        buildLabels();
        draw();
        sync();
    };

    const drag = { active: false, moved: false, startY: 0 };

    const scrollToPointer = (clientY: number, immediate: boolean) => {
        const rect = track.getBoundingClientRect();
        const scale = rect.height / document.documentElement.scrollHeight;
        const target = (clientY - rect.top) / scale - window.innerHeight / 2;
        scrollToTarget(target, { immediate });
    };

    track.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        track.setPointerCapture(e.pointerId);
        drag.active = true;
        drag.moved = false;
        drag.startY = e.clientY;
    });
    track.addEventListener('pointermove', (e) => {
        if (!drag.active) return;

        if (!drag.moved && Math.abs(e.clientY - drag.startY) < 3) return;
        drag.moved = true;
        scrollToPointer(e.clientY, true);
    });

    const endDrag = (e: PointerEvent) => {
        if (!drag.active) return;

        if (!drag.moved) scrollToPointer(e.clientY, false);
        trackEvent('minimap_used', { action: drag.moved ? 'track_drag' : 'track_click' });
        drag.active = false;
        drag.moved = false;
        drag.startY = 0;
    };

    track.addEventListener('pointerup', endDrag);
    track.addEventListener('pointercancel', endDrag);

    measure();
    root.classList.remove('invisible');
    let measureRaf = 0;

    const scheduleMeasure = () => {
        if (
            document.documentElement.clientWidth === pageWidth &&
            document.documentElement.scrollHeight === pageHeight &&
            track.clientHeight === trackHeight
        ) {
            return;
        }

        cancelAnimationFrame(measureRaf);
        measureRaf = requestAnimationFrame(measure);
    };

    const ro = new ResizeObserver(scheduleMeasure);
    ro.observe(document.body);
    window.addEventListener('scroll', onScroll, { passive: true });
}
