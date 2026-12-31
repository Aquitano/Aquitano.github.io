/**
 * Where the page is scrolled to, how large the window is, and how large one pixel of the page's pixel art is. All of it is
 * in CSS pixels and as it was when the frame began. Asking the window for it after something was written makes the browser restyle the page
 * in the middle of the frame.
 */
export const view = { y: 0, width: 0, height: 0, cell: 3 };

export const readView = () => {
    view.y = window.scrollY;
    view.width = window.innerWidth;
    view.height = window.innerHeight;
};

/** Only another size of the window changes it. Sky.astro reads it then, before anything else hears of that. */
export const readCell = () => {
    view.cell = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cell')) || 3;
};

if (typeof window !== 'undefined') {
    readView();
    readCell();
}
