import { COLORS, chanceOf, clamp01, type Fill, type Point, type Scene } from './scene';

/** A hundred columns by fifty rows make 5,000 edits. */
export const SHEET = { x: 15, y: 10, columns: 100, rows: 50 };

const GROUND = 86;

/** Seconds until the check begins, that it takes for the whole sheet, and that a wrong edit takes to fall. */
const CHECK = { waits: 0.35, takes: 0.9, falls: 0.5 };

/** How many wrong edits a press scatters, how far, and how many a stroke leaves on its way. */
const THROWS = { count: 40, reach: 11, stroke: 3, near: 2.2 };

/** Columns of the heap below the sheet, and how high it gets before the oldest ones are gone. */
const HEAP = { x: 5, columns: 114, most: 900 };

/** A smaller stage than the others have, so that a single edit is large enough to be seen. */
const SIZE = { columns: 124, rows: 87 };

type Edit = { column: number; row: number; caught?: number };

const cellOf = (column: number, row: number) => row * SHEET.columns + column;

const drawTable = (fill: Fill) => {
    const { x, y, columns, rows } = SHEET;
    fill(x - 7, y - 5, columns + 8, rows + 6, COLORS.pale);
    fill(x, y, columns, rows, COLORS.ink);

    for (let row = 1; row < rows; row += 2) fill(x, y + row, columns, 1, '#e6eefe');

    for (let row = 0; row < rows; row += 2) {
        for (let column = 0; column < columns; column += 12) {
            fill(
                x + column + 1,
                y + row,
                Math.min(columns - column - 1, 3 + chanceOf(row * 9 + column) * 7),
                1,
                '#b7cdf8',
            );
        }

        fill(x - 5, y + row, 3, 1, COLORS.soft);
    }

    for (let column = 0; column < columns; column += 12)
        fill(x + column + 1, y - 3, Math.min(columns - column - 1, 7), 1, COLORS.soft);
};

/** A table that anybody can write nonsense into. One check of all 5,000 edits throws it out again. */
export const createSheet = (calm: boolean): Scene => {
    const wrong = new Map<number, Edit>();
    const heap = Array.from({ length: HEAP.columns }, () => 0);
    let began = Infinity;
    let caught = 0;

    const write = (at: Point, now: number) => {
        const column = Math.floor(at.x - SHEET.x);
        const row = Math.floor(at.y - SHEET.y);

        if (column < 0 || row < 0 || column >= SHEET.columns || row >= SHEET.rows) return;

        const cell = cellOf(column, row);

        if (!wrong.has(cell)) wrong.set(cell, { column, row });

        if (!isChecking(now)) began = now + CHECK.waits;
    };

    const isChecking = (now: number) => now >= began && now < began + CHECK.takes;

    const scatter = (at: Point, now: number, count: number, reach: number) => {
        for (let i = 0; i < count; i++) {
            const turn = Math.random() * Math.PI * 2;
            const away = Math.sqrt(Math.random()) * reach;
            write({ x: at.x + Math.cos(turn) * away, y: at.y + Math.sin(turn) * away }, now);
        }
    };

    /** The wrong edits land on the lowest place of the heap that is close to where they fall. */
    const drop = ({ column }: Edit) => {
        const under = SHEET.x + column - HEAP.x;
        const near = [0, -1, 1, -2, 2, -3, 3].map((step) => Math.min(HEAP.columns - 1, Math.max(0, under + step)));
        const lowest = Math.min(...near.map((place) => heap[place]));
        const place = near.find((one) => heap[one] === lowest) ?? under;
        heap[place]++;
    };

    /** Brings everything up to a moment: which edits the check has passed, and which have landed. */
    const settle = (now: number) => {
        const passed = clamp01((now - began) / CHECK.takes) * SHEET.columns;

        for (const [cell, edit] of wrong) {
            if (edit.caught === undefined && now >= began && edit.column < passed) {
                edit.caught = now;
                caught++;
            } else if (edit.caught !== undefined && (calm || now - edit.caught >= CHECK.falls)) {
                wrong.delete(cell);
                drop(edit);
            }
        }

        if (now < began + CHECK.takes) return;

        // Whatever somebody wrote behind the line while it was on its way gets a check of its own.
        began = [...wrong.values()].some((edit) => edit.caught === undefined) ? now + CHECK.waits : Infinity;

        if (caught > HEAP.most) {
            heap.fill(0);
            caught = 0;
        }
    };

    const press = (now: number, at?: Point) => {
        const inside = { x: SHEET.x + 14 + Math.random() * 72, y: SHEET.y + 12 + Math.random() * 26 };
        scatter(at ?? inside, now, THROWS.count, at ? THROWS.near * 2 : THROWS.reach);
    };

    return {
        size: SIZE,
        greet: press,
        press,
        sweep: (now, at) => scatter(at, now, THROWS.stroke, THROWS.near),
        isBusy: (now) => wrong.size > 0 || isChecking(now),
        reads: (now) =>
            (isChecking(now) ? Math.round(clamp01((now - began) / CHECK.takes) * 5000) : 5000).toLocaleString('en'),
        tells: () => (caught ? `${caught} wrong ${caught === 1 ? 'edit' : 'edits'} caught` : ''),
        draw: (fill, now) => {
            settle(now);
            drawTable(fill);
            fill(HEAP.x, GROUND, HEAP.columns, 1, COLORS.pale);

            for (const [place, height] of heap.entries()) {
                if (height) fill(HEAP.x + place, GROUND - height, 1, height, COLORS.lost);
            }

            for (const { column, row, caught: since } of wrong.values()) {
                const fallen = since === undefined ? 0 : clamp01((now - since) / CHECK.falls) ** 2;
                const y = SHEET.y + row;
                fill(SHEET.x + column, y + fallen * (GROUND - 1 - y), 1, 1, COLORS.lost);
            }

            if (isChecking(now)) {
                const line = Math.floor(clamp01((now - began) / CHECK.takes) * SHEET.columns);
                fill(SHEET.x + line, SHEET.y - 6, 2, SHEET.rows + 8, COLORS.sign);
            }
        },
    };
};
