/**
 * Where the page is scrolled to and how large the window is, in CSS pixels, as it was when the frame began. Asking the
 * window for it after something was written makes the browser restyle the page in the middle of the frame.
 */
export const view = { y: 0, width: 0, height: 0 };

export const readView = () => {
    view.y = window.scrollY;
    view.width = window.innerWidth;
    view.height = window.innerHeight;
};

if (typeof window !== 'undefined') readView();
