const griffinAssetBase = '/showcase/griffin';

export function getGriffinAsset(path: string) {
    return `${griffinAssetBase}/${path}`;
}

export const griffinStylesheets = ['css/style.css'].map((path) => getGriffinAsset(path));
