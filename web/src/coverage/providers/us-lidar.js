const points = n => n >= 1e9 ? `${(n / 1e9).toFixed(1)} billion` : `${Math.round(n / 1e6)} million`;
export default {
  id: 'us-lidar', name: 'Laser scans, United States', short: 'USGS 3DEP', color: [240, 140, 62], file: 'us-lidar.json', gives: f => ({ scan: f.density }),
  describe: f => ({ title: f.name.replace(/_/g, ' '), lines: [`${f.density} points per m² on average`, f.year ? `Flown until ${f.year}` : 'Year not stated', `${points(f.points)} points${f.ql ? `, USGS quality level ${f.ql.replace(/^QL\s*/, '')}` : ''}`] }),
  licence: 'Public domain', access: 'Streamed from the open bucket usgs-lidar-public, without a key', credit: [['USGS 3D Elevation Program', 'https://www.usgs.gov/3d-elevation-program']], page: 'https://registry.opendata.aws/usgs-lidar/',
  note: 'Outlines from the index of the open bucket. Points per m² is the number of points divided by the area of the outline, so real density varies within a scan. Some USGS scans exist only as files and are not in this bucket.',
};
