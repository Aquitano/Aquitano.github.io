const griffinAssetBase = '/showcase/griffin';

export function getGriffinAsset(path: string) {
    return `${griffinAssetBase}/${path}`;
}

/** The shared stylesheets, with the page's own slider plugin ahead of the theme that overrides it. */
export const griffinStylesheets = (...plugins: string[]) =>
    ['css/preloader.css', ...plugins, 'css/style.css'].map((path) => getGriffinAsset(path));

/** The shared scripts, with the page's own slider plugin ahead of the script that starts it. */
export const griffinPageScripts = (...plugins: string[]) =>
    ['js/jquery.min.js', 'js/bootstrap.min.js', ...plugins, 'js/custom.js'].map((path) => getGriffinAsset(path));
