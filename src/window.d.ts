interface Window {
    /** Settles once the drawing of a project has arrived on this page (src/lib/projectFlight.ts). Whatever keeps the browser
     *  busy for long waits for it. */
    drawingLanded?: Promise<void>;
}
