import { boxOf, type Box } from './places';

type Shown = { box: Box; shown: number };

/** What the numbers of the jobs count. It is right below each number, wherever that hangs. */
export function createCaptions() {
    const captions = new Map(
        [...document.querySelectorAll<HTMLElement>('[data-caption]')].map((el) => [el.dataset.caption ?? '', el]),
    );

    return {
        /** The room that the caption of a picture takes below it, in CSS pixels. */
        heightOf: (id: string) => {
            const caption = captions.get(id);

            return caption ? boxOf(caption).height : 0;
        },
        /** Puts each caption below its picture, and takes away those of all others. */
        hang: (all: Map<string, Shown>) => {
            for (const [id, el] of captions) {
                const hangs = all.get(id);
                el.toggleAttribute('data-live', hangs !== undefined);

                if (!hangs) {
                    el.style.opacity = '';

                    continue;
                }

                const { box, shown } = hangs;
                const x = Math.round(box.x + (box.width - boxOf(el).width) / 2);
                el.style.opacity = shown < 1 ? shown.toFixed(3) : '';
                el.style.transform = `translate(${x}px, ${Math.round(box.y + box.height)}px)`;
            }
        },
    };
}
