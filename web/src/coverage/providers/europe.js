export const france = {
  id: 'fr-lidar', name: 'Laser scans, France', short: 'IGN LiDAR HD', color: [214, 104, 196], file: 'fr-lidar.json', grid: true, gives: f => ({ scan: f.density }),
  describe: f => ({ title: 'LiDAR HD', lines: [`About ${f.density} points per m² (middle value of the scans of that year)`, f.year ? `Flown in ${f.year}` : 'Year not stated'] }),
  licence: 'Licence Ouverte 2.0', access: 'One file per square kilometre, without a key', credit: [['IGN, LiDAR HD', 'https://cartes.gouv.fr/']], page: 'https://cartes.gouv.fr/rechercher-une-donnee/dataset/IGNF_NUAGES-DE-POINTS-LIDAR-HD',
  note: 'Squares that IGN lists as published, mainland France and Corsica. Overseas regions are left out.',
};
export const netherlands = {
  id: 'nl-lidar', name: 'Laser heights, Netherlands', short: 'AHN', color: [236, 96, 96], file: 'nl-lidar.json', grid: true, gives: () => ({ scan: 10 }),
  describe: () => ({ title: 'Actueel Hoogtebestand Nederland', lines: ['Surface heights every 0.5 m, made from a laser scan', 'At least 10 points per m², according to AHN'] }),
  licence: 'Public domain (CC0)', access: 'One file per map sheet of 5 × 6.25 km, without a key', credit: [['Rijkswaterstaat, AHN', 'https://www.ahn.nl/']], page: 'https://service.pdok.nl/rws/actueel-hoogtebestand-nederland/atom/index.xml',
  note: 'Whole map sheets, so some sea and some land across the border is inside the outline.', squares: true,
};
export const switzerland = {
  id: 'ch-lidar', name: 'Laser heights, Switzerland', short: 'swisstopo', color: [230, 60, 60], file: 'ch-lidar.json', grid: true, gives: () => ({ scan: 15 }),
  describe: () => ({ title: 'swissSURFACE3D and swissALTI3D', lines: ['Heights every 0.5 m, with and without trees and buildings, made from a laser scan', 'Roof shapes of every building from swissBUILDINGS3D'] }),
  licence: 'Free to use with credit (Open Government Data of swisstopo)', access: 'One file per square kilometre, without a key', credit: [['© swisstopo', 'https://www.swisstopo.admin.ch/en/height-model-swisssurface3d-raster']], page: 'https://www.swisstopo.admin.ch/en/height-model-swisssurface3d-raster',
  note: 'The whole of Switzerland and Liechtenstein: the outline is the border, from Natural Earth.',
};
export const nrw = {
  id: 'de-nw-lidar', name: 'Laser heights, North Rhine-Westphalia', short: 'Geobasis NRW', color: [250, 170, 40], file: 'de-nw-lidar.json', grid: true, gives: () => ({ scan: 4 }),
  describe: () => ({ title: 'DOM1 and DGM1', lines: ['Heights every 1 m, with and without trees and buildings, made from a laser scan', 'Roof shapes of every building from the LoD2 model of the state'] }),
  licence: 'Data licence Germany – zero – 2.0', access: 'One file per square kilometre, without a key', credit: [['Geobasis NRW, dl-de/zero-2-0', 'https://www.opengeodata.nrw.de/produkte/geobasis/']], page: 'https://www.opengeodata.nrw.de/produkte/geobasis/hm/',
  note: 'The whole state: the outline is its border, from Natural Earth.',
};
export const flanders = {
  id: 'vl-lidar', name: 'Laser heights, Flanders and Brussels', short: 'Digitaal Vlaanderen', color: [250, 210, 60], file: 'vl-lidar.json', grid: true, gives: () => ({ scan: 16 }),
  describe: () => ({ title: 'DHMV II', lines: ['Heights every 1 m, with and without trees and buildings, made from a laser scan of 2013 to 2015'] }),
  licence: 'Modellicentie Gratis Hergebruik (free, with credit)', access: 'Any rectangle on request, without a key', credit: [['Digitaal Vlaanderen, DHMV II', 'https://www.vlaanderen.be/digitaal-vlaanderen/onze-oplossingen/geografische-webdiensten/digitaal-hoogtemodel']], page: 'https://www.vlaanderen.be/digitaal-vlaanderen/onze-oplossingen/geografische-webdiensten/digitaal-hoogtemodel',
  note: 'Flanders and Brussels: the outline is their border, from Natural Earth.',
};
export const england = {
  id: 'en-lidar', name: 'Laser scans, England', short: 'Environment Agency', color: [176, 206, 84], file: 'en-lidar.json', grid: true, gives: () => ({ scan: 1 }),
  describe: f => ({ title: 'National LIDAR Programme', lines: ['Heights every 1 m, with and without trees and buildings', 'The index does not list points per m²', f.year ? `Flown in ${f.year}` : 'Year not stated'] }),
  licence: 'Open Government Licence', access: 'Any rectangle on request, without a key', credit: [['© Environment Agency copyright and/or database right 2022', 'https://www.data.gov.uk/dataset/f0db0249-f17b-4036-9e65-309148c97ce4/national-lidar-programme']], page: 'https://environment.data.gov.uk/explore/9f0fa3fc-a860-4729-adc9-47fe53f658d0',
  note: 'Outlines of the surveyed parts of each sheet.',
};
