export const copernicus = {
  id: 'copernicus', name: 'Heights, whole world', short: 'Copernicus, 30 or 90 m', color: [126, 120, 230], file: 'copernicus.json', squares: true, gives: f => ({ heights: f.res }),
  describe: f => ({ title: `Copernicus DEM GLO-${f.res}`, lines: [`One height every ${f.res} m, buildings and trees included`, ...(f.res === 90 ? ['The 30 m version is not released for this square'] : [])] }),
  licence: 'Free, with a required notice', access: 'One file per square degree, without a key', credit: [['© DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved', 'https://copernicus-dem-30m.s3.amazonaws.com/readme.html']], page: 'https://copernicus-dem-30m.s3.amazonaws.com/readme.html',
  note: 'Squares of one degree from the list of files. A square that touches land is listed whole, also its sea.',
};
export const sentinel = {
  id: 'sentinel', name: 'Satellite pictures, whole world', short: 'Sentinel-2, 10 m', color: [82, 178, 168], file: 'worldcover.json', squares: true, gives: () => ({ picture: true }),
  describe: () => ({ title: 'Sentinel-2 pictures', lines: ['10 m per pixel', 'Also a land cover map: woods, grass, water, buildings (ESA WorldCover 2021)'] }),
  licence: 'CC BY 4.0', access: 'Map tiles and files, without a key', credit: [['© ESA WorldCover project, contains modified Copernicus Sentinel data', 'https://esa-worldcover.org/']], page: 'https://esa-worldcover.org/en/data-access',
  note: 'The satellite pictures have no published outline. These are the 3 degree squares of ESA WorldCover, a world map made from the same satellites, which shows where 10 m pictures of land were good enough to use.',
};
const NAMES = { kartverket: 'Kartverket, Norway', pgdc_5m: 'ArcticDEM', nrcan_cdem: 'Canadian Digital Elevation Model', ned: 'USGS 3DEP', ned13: 'USGS 3DEP', ned_topobathy: 'USGS 3DEP with sea floor', eudem: 'EU-DEM', srtm: 'SRTM', mx_lidar: 'INEGI, Mexico', uk_lidar: 'Environment Agency, England', gmted: 'GMTED2010', nzlinz: 'LINZ, New Zealand', austria: 'data.gv.at, Austria', geoscience_au: 'Geoscience Australia' };
export const terrain = {
  id: 'terrain', name: 'Heights shown on this globe', short: 'Terrain Tiles sources', color: [200, 160, 120], file: 'terrain.json', ramp: f => f.res <= 5 ? [104, 200, 120] : f.res <= 12 ? [178, 206, 92] : f.res <= 50 ? [222, 178, 78] : f.res <= 100 ? [206, 126, 78] : [150, 96, 130], gives: () => ({}),
  scale: [['5 m or finer', [104, 200, 120]], ['8 to 10 m', [178, 206, 92]], ['20 to 50 m', [222, 178, 78]], ['SRTM: 30 m, nominally 90 m', [206, 126, 78]], ['Over 200 m', [150, 96, 130]]], finest: f => -f.res,
  describe: f => ({ title: NAMES[f.source] || f.source, lines: [f.source === 'srtm' ? 'A height every 30 m, listed as 90 m quality' : `One height every ${f.res} m`, 'Used for the mountains on this globe'] }),
  licence: 'Open, each survey with its own credit', access: 'Map tiles, without a key', credit: [['Terrain Tiles on AWS', 'https://github.com/tilezen/joerd/blob/master/docs/attribution.md']], page: 'https://github.com/tilezen/joerd/blob/master/docs/data-sources.md',
  note: 'The published outlines of the surveys inside the height tiles, merged here on a grid of about 5 km. They do not count for the tiers.',
};
