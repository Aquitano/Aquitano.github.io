import { COLORS, STAGE, chanceOf, clamp01, interpolate, smooth, type Fill, type Point, type Scene } from './scene';

/** 310 lines, each for a hundred of the 31,000. */
const LINES = { files: 10, before: 31, after: 186 };

const FILE = { x: 11, across: 14, line: 3, width: 11 };

const GROUND = 100;

/** Taller than the others, for what the ticks below the files say. */
const SIZE = { columns: STAGE.columns, rows: 118 };

/** Seconds that one file takes, and until the next one begins when all of them change. */
const REWRITES = { file: 0.8, next: 0.22 };

const COBOL = ['#58b09a', '#7fd0b0', '#58b09a'];

const JAVA = ['#ffffff', '#bbd6fe', '#ffffff', '#ffcf40'];

const INDENTS = [0, 2, 4, 4, 2, 4, 2, 0];

const TICK = [
    [0, 2],
    [1, 3],
    [2, 2],
    [3, 1],
    [4, 0],
];

/** The lines that are left of a file, 186 in all of them together. */
const leftOf = (file: number) => (file < LINES.after % LINES.files ? 19 : 18);

type File = { isJava: boolean; changed: number };

/** A row of files. Each can be rewritten, and written back, and does the same as before. */
export const createRewrite = (calm: boolean): Scene => {
    const files: File[] = Array.from({ length: LINES.files }, () => ({ isJava: true, changed: -Infinity }));
    /** What the current stroke turns the files into that it comes across. */
    let strokes = true;

    /** How far a file is from its old language to its new one. */
    const changedBy = ({ changed }: File, now: number) => (calm ? 1 : clamp01((now - changed) / REWRITES.file));

    /** How much of a file can be seen in Java, from 0 to 1. */
    const javaIn = (file: File, now: number) => (file.isJava ? changedBy(file, now) : 1 - changedBy(file, now));

    /** A file that is still at it turns around where it is, and one that waits for its turn need not wait any longer. */
    const change = (file: File, isJava: boolean, now: number, wait = 0) => {
        const share = changedBy(file, now);

        if (file.isJava === isJava) file.changed = Math.min(file.changed, now + wait);
        else Object.assign(file, { isJava, changed: now + (share === 1 ? wait : (share - 1) * REWRITES.file) });
    };

    const changeAll = (isJava: boolean, now: number) => {
        for (const [index, file] of files.entries()) change(file, isJava, now, index * REWRITES.next);
    };

    const countJava = () => files.filter(({ isJava }) => isJava).length;

    const inJava = () => `${countJava()} of ${files.length} files in Java`;

    const fileAt = ({ x }: Point) => files.at(Math.max(0, Math.floor((x - FILE.x + 1) / FILE.across)));

    const drawFile = (fill: Fill, file: File, index: number, now: number) => {
        const left = FILE.x + index * FILE.across;
        const count = leftOf(index);
        const share = changedBy(file, now);
        const java = javaIn(file, now);

        for (let line = count; line < LINES.before; line++) {
            fill(left, GROUND - FILE.line * (line + 1), 5 + chanceOf(index * 9 + line) * 6, 2, 'rgb(3 4 15 / 0.22)');
        }

        for (let line = 0; line < LINES.before; line++) {
            const goal = Math.floor((line * count) / LINES.before);
            const stays = line === 0 || goal !== Math.floor(((line - 1) * count) / LINES.before);
            const seed = index * 40 + line;
            const y = GROUND - FILE.line * (interpolate(line, goal, smooth(java)) + 1);

            // From top to bottom, like somebody who reads it
            const isRead = java > 0.15 + (1 - line / LINES.before) * 0.5;

            if (!stays) {
                if (isRead && java > 0.75) continue;

                const width = 6 + chanceOf(seed) * 5;
                fill(left, y, width, 2, isRead ? COLORS.lost : COBOL[line % COBOL.length]);
            } else if (isRead) {
                const indent = INDENTS[(goal + index) % INDENTS.length];
                const width = 3 + chanceOf(seed + 7) * (FILE.width - indent - 3);
                const color = JAVA[Math.floor(chanceOf(seed + 3) * JAVA.length)];
                fill(left + indent, y, width, 2, color);
            } else {
                fill(left, y, 6 + chanceOf(seed) * 5, 2, COBOL[line % COBOL.length]);
            }
        }

        const isChecked = share === 1;

        for (const [x, y] of TICK) fill(left + 3 + x, GROUND + 4 + y, 1, 2, isChecked ? COLORS.sign : COLORS.soft);
    };

    return {
        size: SIZE,
        choose: (way, now) => changeAll(way === 'after', now),
        way: () => {
            if (files.every((file) => file.isJava)) return 'after';

            return files.some((file) => file.isJava) ? undefined : 'before';
        },
        press: (now, at) => {
            const file = at && fileAt(at);

            if (!file) return;

            strokes = javaIn(file, now) < 0.5;
            change(file, strokes, now);
        },
        sweep: (now, at) => {
            const file = fileAt(at);

            if (file) change(file, strokes, now);
        },
        greet: (now) => {
            for (const [index, file] of files.entries()) file.changed = now + index * REWRITES.next;
        },
        step: (now, by) => {
            const rest = by > 0 ? files.filter((one) => !one.isJava) : files.filter((one) => one.isJava).toReversed();

            for (const file of rest.slice(0, Math.abs(by))) change(file, by > 0, now);
        },
        stands: countJava,
        isBusy: (now) => files.some((file) => changedBy(file, now) < 1),
        tells: (now) => {
            const written = files.map((file) => javaIn(file, now));

            if (written.every((java) => java === 1)) return ['Java: 40% less code'];

            if (written.every((java) => java === 0)) return ['COBOL: about 31,000 lines'];

            return [`${written.filter((java) => java === 1).length} of ${files.length} files in Java`];
        },
        says: inJava,
        draw: (fill, now) => {
            fill(FILE.x - 2, GROUND, LINES.files * FILE.across, 1, COLORS.soft);

            for (const [index, file] of files.entries()) drawFile(fill, file, index, now);
        },
    };
};
