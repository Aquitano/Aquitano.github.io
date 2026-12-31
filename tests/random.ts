/** The same numbers from 0 to 1 for the same seed (mulberry32), so that a failure can be played again. */
export const seeded = (seed: number) => {
    let state = seed;

    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
        mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;

        return ((mixed ^ (mixed >>> 14)) >>> 0) / 2 ** 32;
    };
};

/** Leaves out one step after the other for as long as what is left still fails. */
export const shrink = async <Step>(steps: Step[], fails: (steps: Step[]) => boolean | Promise<boolean>) => {
    let least = steps;

    for (let i = 0; i < least.length;) {
        const fewer = least.toSpliced(i, 1);

        if (await fails(fewer)) least = fewer;
        else i += 1;
    }

    return least;
};
