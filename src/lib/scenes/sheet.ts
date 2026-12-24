import { COLORS, chanceOf, clamp01, type Fill, type Point, type Scene } from './scene';

/** A hundred columns by fifty rows make 5,000 edits. */
export const SHEET = { x: 15, y: 10, columns: 100, rows: 50 };

/** Seconds until the check begins, and that it takes for the whole sheet. */
const CHECK = { waits: 0.35, takes: 0.9 };

/** How many wrong edits a press scatters, how far, and how many a stroke leaves on its way. */
const THROWS = { count: 40, reach: 11, stroke: 3, near: 2.2 };

/** A smaller stage than the others have, so that a single edit is large enough to be seen. */
const SIZE = { columns: 124, rows: 76 };

type Edit = { column: number; row: number; isFlagged: boolean };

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

/** A table that anybody can write nonsense into. One check of all 5,000 edits flags every wrong one. */
export const createSheet = (calm: boolean): Scene => {
    const wrong = new Map<number, Edit>();
    let began = Infinity;

    /** How much of the table the check has passed. With less motion it takes no time. */
    const shareAt = (now: number) => {
        if (now < began) return 0;

        return calm ? 1 : clamp01((now - began) / CHECK.takes);
    };

    const isChecking = (now: number) => now >= began && shareAt(now) < 1;

    const flagged = () => [...wrong.values()].filter(({ isFlagged }) => isFlagged);

    const write = (at: Point, now: number) => {
        const column = Math.floor(at.x - SHEET.x);
        const row = Math.floor(at.y - SHEET.y);

        if (column < 0 || row < 0 || column >= SHEET.columns || row >= SHEET.rows) return;

        const cell = cellOf(column, row);

        if (!wrong.has(cell)) wrong.set(cell, { column, row, isFlagged: false });

        if (!isChecking(now)) began = now + (calm ? 0 : CHECK.waits);
    };

    const scatter = (at: Point, now: number, count: number, reach: number) => {
        for (let i = 0; i < count; i++) {
            const turn = Math.random() * Math.PI * 2;
            const away = Math.sqrt(Math.random()) * reach;
            write({ x: at.x + Math.cos(turn) * away, y: at.y + Math.sin(turn) * away }, now);
        }
    };

    /** Flags whatever the check has passed at a moment. */
    const check = (now: number) => {
        for (const edit of wrong.values()) edit.isFlagged ||= edit.column < shareAt(now) * SHEET.columns;

        if (isChecking(now)) return;

        // Whatever somebody wrote behind the line while it was on its way gets a check of its own.
        began = flagged().length < wrong.size ? now + CHECK.waits : Infinity;
    };

    const press = (now: number, at?: Point) => {
        // Once everything is flagged, the next edits go into a clean table.
        if (began === Infinity) wrong.clear();

        const inside = { x: SHEET.x + 14 + Math.random() * 72, y: SHEET.y + 12 + Math.random() * 26 };
        scatter(at ?? inside, now, THROWS.count, at ? THROWS.near * 2 : THROWS.reach);
    };

    const flags = () => {
        const { length } = flagged();

        return length ? `${length} wrong ${length === 1 ? 'edit' : 'edits'} flagged` : '';
    };

    return {
        size: SIZE,
        greet: press,
        press,
        sweep: (now, at) => scatter(at, now, THROWS.stroke, THROWS.near),
        isBusy: () => began < Infinity,
        tells: (now) => {
            const checked = Math.round(shareAt(now) * SHEET.columns * SHEET.rows);

            return [isChecking(now) ? `${checked.toLocaleString('en')} edits checked` : flags()];
        },
        says: () => `5,000 edits checked, ${flags()}.`,
        draw: (fill, now) => {
            if (now >= began) check(now);

            drawTable(fill);

            for (const { column, row } of flagged()) fill(SHEET.x + column - 1, SHEET.y + row - 1, 3, 3, COLORS.sign);

            for (const { column, row } of wrong.values()) fill(SHEET.x + column, SHEET.y + row, 1, 1, '#e0401c');

            if (isChecking(now)) {
                const line = Math.floor(shareAt(now) * SHEET.columns);
                fill(SHEET.x + line, SHEET.y - 6, 2, SHEET.rows + 8, COLORS.sign);
            }
        },
    };
};
