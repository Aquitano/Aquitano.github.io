/** What stands for each project, in the page's own pixels. */
const DRAWN = new Map([
    [
        'aqt-sync',
        [
            '.wwwwwwwww.',
            'wwwiiiiiiib',
            'wwiiiiiiiib',
            'wiiiiiiiiib',
            'wiiiiiiiiib',
            'wiiiiiiiiib',
            'wiiiiiiiiib',
            'wiiiiiiiibb',
            'wiiiiiiibbb',
            'wiiiiiibbbb',
            '.bbbbbbbbb.',
        ],
    ],
    [
        'aqt-health',
        [
            '..ppp...ppp..',
            '.pwwpp.ppppp.',
            'pwwpppppppppr',
            'pwppppppppprr',
            'ppppppppppprr',
            '.ppppppppprr.',
            '..ppppppprr..',
            '...ppppprr...',
            '....ppprr....',
            '.....prr.....',
            '......r......',
        ],
    ],
    [
        'chill-flow',
        [
            '...mmmmmmmm',
            '...mmmmmmmm',
            '...m......m',
            '...m......m',
            '...m......m',
            '...m......m',
            '...m......m',
            '.mmm...mmmm',
            'mmmm..mmmmm',
            'mmmt..mmmmt',
            '.tt....ttt.',
        ],
    ],
    [
        'bettergaming',
        [
            '...yyyyy...',
            '.yywwwyyyo.',
            '.ywyyyyyyo.',
            'ywyyyooyyyo',
            'ywyyyooyyyo',
            'ywyyyooyyyo',
            'ywyyyooyyyo',
            'yyyyyooyyyo',
            '.yyyyyyyoo.',
            '.yyyyyyooo.',
            '...ooooo...',
        ],
    ],
    [
        'griffin-energy',
        [
            '.sssssss.',
            'swwssssgg',
            'dwddddddd',
            'dwdddyddd',
            'dwddyyddd',
            'dwdyyyddd',
            'dwddyyyyd',
            'dwddyyydd',
            'dwdddyydd',
            'dwdddyddd',
            'dwddddddd',
            'swwssssgg',
            '.ggggggg.',
        ],
    ],
    [
        'frontiers-to-space',
        [
            '...ooooo...',
            '..olllooo..',
            '.olwllooor.',
            '.olllooorr.',
            '.ollooooor.',
            '.ooooooorr.',
            '..oooooor..',
            '...ooorr...',
            '....orr....',
            '.....r.....',
            '.....n.....',
            '.....n.....',
            '....www....',
            '....wrw....',
        ],
    ],
]);

const COLORS = new Map([
    ['w', '#ffffff'],
    ['i', '#8fd3f4'],
    ['b', '#3f86c4'],
    ['p', '#ff5a82'],
    ['r', '#c4303f'],
    ['m', '#2f9e8c'],
    ['t', '#1c6d63'],
    ['y', '#ffd75e'],
    ['o', '#f0761f'],
    ['l', '#ffad70'],
    ['s', '#c3cbe6'],
    ['g', '#8590b8'],
    ['d', '#1f5a4c'],
    ['n', '#4c578a'],
]);

/** A small picture of a project, or nothing where it has none. Its canvas has one pixel for each of the page's. */
export function drawThing(project: string) {
    const rows = DRAWN.get(project);
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    if (!rows || !ctx) return undefined;

    canvas.width = rows[0].length;
    canvas.height = rows.length;

    for (const [y, row] of rows.entries()) {
        for (const [x, key] of Array.from(row).entries()) {
            ctx.fillStyle = COLORS.get(key) ?? 'transparent';
            ctx.fillRect(x, y, 1, 1);
        }
    }

    return canvas;
}
