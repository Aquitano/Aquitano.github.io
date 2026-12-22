/** Empty cells kept around the words, so drifting edges are not cut off. */
export const WORDS_EDGE = 20;

/** Lays a blurred copy under the letters, so their edges have a slope the noise can eat into. */
function soften(sharp: HTMLCanvasElement, blur: number) {
    const small = document.createElement('canvas');
    small.width = Math.ceil(sharp.width / blur);
    small.height = Math.ceil(sharp.height / blur);
    small.getContext('2d')?.drawImage(sharp, 0, 0, sharp.width / blur, sharp.height / blur);

    const soft = document.createElement('canvas');
    soft.width = sharp.width;
    soft.height = sharp.height;
    const ctx = soft.getContext('2d');

    if (!ctx) return sharp;

    ctx.globalAlpha = 0.5;
    ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(small, 0, 0, small.width * blur, small.height * blur);
    ctx.drawImage(sharp, 0, 0);

    return soft;
}

/**
 * Draws a heading's words at one pixel per cell. Each letter goes exactly where the browser laid it out, so the drawing
 * keeps the heading's size, line breaks and kerning at any width.
 */
export function drawLetters(heading: HTMLElement, cell: number) {
    const box = heading.getBoundingClientRect();
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(box.width / cell) + WORDS_EDGE * 2;
    canvas.height = Math.ceil(box.height / cell) + WORDS_EDGE * 2;
    const ctx = canvas.getContext('2d');

    if (!ctx) return canvas;

    const { fontFamily, fontSize, fontWeight } = getComputedStyle(heading);
    const size = parseFloat(fontSize) / cell;
    ctx.font = `${fontWeight} ${size}px ${fontFamily}`;
    ctx.fillStyle = ctx.strokeStyle = '#fff';
    ctx.lineJoin = 'round';
    ctx.lineWidth = size * 0.03;

    const range = document.createRange();
    const texts = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);

    while (texts.nextNode()) {
        const node = texts.currentNode;

        if (!(node instanceof Text) || node.parentElement?.closest('.sr-only')) continue;

        for (let i = 0; i < node.data.length; i++) {
            if (!node.data[i].trim()) continue;

            range.setStart(node, i);
            range.setEnd(node, i + 1);
            const letter = range.getBoundingClientRect();
            const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = ctx.measureText(node.data[i]);
            const x = (letter.left - box.left) / cell + WORDS_EDGE;
            const middle = ((letter.top + letter.bottom) / 2 - box.top) / cell + WORDS_EDGE;
            const baseline = middle + (ascent - descent) / 2;
            ctx.strokeText(node.data[i], x, baseline);
            ctx.fillText(node.data[i], x, baseline);
        }
    }

    return canvas;
}

/** The same drawing with soft edges, for the sky to turn into clouds. */
export const drawWords = (heading: HTMLElement, cell: number) =>
    soften(drawLetters(heading, cell), Math.max(2, parseFloat(getComputedStyle(heading).fontSize) / cell / 15));
