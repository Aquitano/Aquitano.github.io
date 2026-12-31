import { COLORS, chanceOf, clamp01, interpolate, type Fill, type Point, type Scene } from './scene';

/** A hundred columns by fifty rows make 5,000 edits. */
const SHEET = { x: 15, y: 10, columns: 100, rows: 50 };

/** Seconds until the check begins, and that it takes for the whole sheet. */
const CHECK = { waits: 0.9, takes: 0.9 };

/** How many wrong edits a press leaves, how many a stroke leaves on its way, and how far from it. */
const THROWS = { least: 14, most: 30, stroke: 3, near: 2.2 };

/** A smaller stage than the others have, so that a single edit is large enough to be seen. */
const SIZE = { columns: 124, rows: 92 };

/** One of the broken cells from close up, below the table. */
const CLOSE_UP = { x: 1, y: 77, width: 122, height: 14 };

/** What is in that cell, and what the check finds. */
const BROKEN = { cell: '<b>Offer</b', finding: '<b>Offer</b needs a >' };

type Edit = { column: number; row: number; isFlagged: boolean };

const cellOf = (column: number, row: number) => row * SHEET.columns + column;

const isInTable = ({ x, y }: Point) =>
    x >= SHEET.x && y >= SHEET.y && x < SHEET.x + SHEET.columns && y < SHEET.y + SHEET.rows;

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

const drawCloseUp = (fill: Fill, isFlagged: boolean) => {
    const { x, y, width, height } = CLOSE_UP;
    fill(x - 1, y - 1, width + 2, height + 2, isFlagged ? COLORS.sign : COLORS.lost);
    fill(x, y, width, height, COLORS.dark);
};

/** A table whose cells anybody can break. One check of all 5,000 edits flags every broken one. */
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
        if (!isInTable(at)) return;

        const column = Math.floor(at.x - SHEET.x);
        const row = Math.floor(at.y - SHEET.y);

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

        const count = Math.round(interpolate(THROWS.least, THROWS.most, Math.random()));

        if (at && isInTable(at)) {
            scatter(at, now, count, THROWS.near * 2);

            return;
        }

        // Mistakes are all over a table and not in one place.
        for (let i = 0; i < count; i++) {
            const place = { x: Math.random() * SHEET.columns, y: Math.random() * SHEET.rows };
            write({ x: SHEET.x + place.x, y: SHEET.y + place.y }, now);
        }
    };

    const flags = () => {
        const { length } = flagged();

        return length ? `${length} broken ${length === 1 ? 'cell' : 'cells'} caught in time` : '';
    };

    return {
        size: SIZE,
        greet: press,
        press,
        sweep: (now, at) => scatter(at, now, THROWS.stroke, THROWS.near),
        isBusy: () => began < Infinity,
        tells: (now) => {
            const checked = Math.round(shareAt(now) * SHEET.columns * SHEET.rows);

            if (!wrong.size) return ['', ''];

            const example = flagged().length ? BROKEN.finding : BROKEN.cell;

            if (isChecking(now)) return [`${checked.toLocaleString('en')} edits checked`, example];

            return [began < Infinity ? 'Broken HTML in 5,000 edits' : flags(), example];
        },
        says: () => `5,000 edits checked, ${flags()}.`,
        draw: (fill, now) => {
            if (now >= began) check(now);

            drawTable(fill);

            for (const { column, row } of flagged()) fill(SHEET.x + column - 1, SHEET.y + row - 1, 3, 3, COLORS.sign);

            for (const { column, row } of wrong.values()) fill(SHEET.x + column, SHEET.y + row, 1, 1, '#e0401c');

            if (wrong.size) drawCloseUp(fill, flagged().length > 0);

            if (isChecking(now)) {
                const line = Math.floor(shareAt(now) * SHEET.columns);
                fill(SHEET.x + line, SHEET.y - 6, 2, SHEET.rows + 8, COLORS.sign);
            }
        },
    };
};
