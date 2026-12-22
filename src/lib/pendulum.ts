type Point = { x: number; y: number };

const GRAVITY = 190;

/** Share of its speed the weight keeps each second. */
const KEEPS = 0.3;

const STEP = 1 / 120;

/**
 * A weight on a rope. It has no path of its own and only follows what its anchor does. `widest` is how far to the side
 * it can swing, as a share of the rope.
 */
export function createPendulum() {
    let at: Point | undefined;
    let before: Point = { x: 0, y: 0 };
    let rest = 0;

    return (anchor: Point, rope: number, seconds: number, widest: number) => {
        // A jump along the page carries the weight with it instead of whipping it across the screen.
        if (!at || Math.hypot(at.x - anchor.x, at.y - anchor.y) > rope * 3) {
            at = { x: anchor.x, y: anchor.y + rope };
            before = at;
        }

        rest += Math.min(seconds, 0.05);

        for (; rest >= STEP; rest -= STEP) {
            const keep = KEEPS ** STEP;

            const next: Point = {
                x: at.x + (at.x - before.x) * keep,
                y: at.y + (at.y - before.y) * keep + GRAVITY * STEP * STEP,
            };

            const length = Math.hypot(next.x - anchor.x, next.y - anchor.y) || 1;
            const side = Math.max(-widest, Math.min(widest, (next.x - anchor.x) / length));
            before = at;
            at = { x: anchor.x + side * rope, y: anchor.y + Math.sqrt(1 - side * side) * rope };
        }

        return at;
    };
}
