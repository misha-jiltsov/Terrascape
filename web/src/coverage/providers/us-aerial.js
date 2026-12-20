export default {
  id: 'us-aerial', name: 'Aerial photos, United States', short: 'NAIP', color: [92, 190, 232], file: 'us-aerial.json', gives: f => ({ photo: f.res || 0 }),
  describe: f => ({ title: 'NAIP aerial photos', lines: [f.res ? `${Math.round(f.res * 100)} cm per pixel` : 'Sharpness not stated', `Taken in ${f.year}`] }),
  licence: 'Public domain', access: 'USGS image service, without a key', credit: [['USDA NAIP, USGS', 'https://index.nationalmap.gov/arcgis/rest/services/USGSNAIPImageryIndex/MapServer']], page: 'https://index.nationalmap.gov/arcgis/rest/services/USGSNAIPImageryIndex/MapServer',
  note: 'Every photo in the USGS index, 220,480 of them, covering a quarter of a map sheet each. The index holds the newest year per state and none of Alaska, Hawaii or the territories.',
};
