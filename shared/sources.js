import {monitorSources} from './monitors.js'
// The polling cadence and cache expiration share the same source of truth.
export const sources = {
  ...monitorSources,
  quakes: [
    60,
    'USGS',
    'https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php',
    'All magnitudes in the past 24 hours, M2.5+ for the remainder of 30 days. Origin times and catalog reviews, without a shaking end time.',
  ],
  warnings: [
    60,
    'NOAA NWS',
    'https://www.weather.gov/documentation/services-web-alerts',
    'Active US severe and extreme alerts. Pins use alert polygons or the first matched forecast zone. Unmapped alerts are available in the list.',
  ],
  alerts: [
    180,
    'GDACS',
    'https://www.gdacs.org/xml/rss.xml',
    'Global disaster bulletins for fires, floods, droughts, cyclones and volcanoes. Current refers to the alert, not a verified ongoing hazard.',
  ],
  natural: [
    300,
    'NASA EONET',
    'https://eonet.gsfc.nasa.gov/docs/v3',
    'Dated natural event observations and closures over 30 days, including sea ice. Polygon centers are approximate.',
  ],
  hotspots: [
    600,
    'Thermal observations',
    'https://firms.modaps.eosdis.nasa.gov/active_fire/',
    'Latest global high-confidence VIIRS or MODIS feed, plus recent INPE detections in South America. Heat can be industrial.',
  ],
  regional: [
    300,
    'NSW RFS · NIFC WFIGS',
    'https://www.rfs.nsw.gov.au/fire-information/fires-near-me',
    'Bush and grass fires in New South Wales and current US wildland fire incidents. Times refer to incident updates.',
  ],
  aviation: [
    180,
    'NOAA AWC',
    'https://aviationweather.gov/data/isigmet/',
    'International SIGMET aviation advisories, including thunderstorms and volcanic ash. Markers approximate area centers.',
  ],
  volcanoes: [
    900,
    'USGS HANS',
    'https://volcanoes.usgs.gov/hans-public/',
    'US volcanoes with elevated notices. Each carries its latest notice date.',
  ],
  ice: [
    21600,
    'US National Ice Center',
    'https://usicecenter.gov/Products/AntarcIcebergs',
    'Weekly Antarctic iceberg positions.',
  ],
  aurora: [
    300,
    'NOAA SWPC',
    'https://www.swpc.noaa.gov/products/aurora-30-minute-forecast',
    'OVATION model for both poles. Markers show local peaks in longitude bands. This is a forecast.',
  ],
  webcams: [
    60,
    'Public webcams',
    'https://data.gov.sg/datasets/d_6cdb6b405b25aaaacbaf7689bcc6fae0/view',
    'Public images from Singapore LTA, DriveBC, Transport for London, Fintraffic and GeoNet. Availability and frame times vary.',
  ],
  weather: [
    600,
    'Open-Meteo · NOAA METAR',
    'https://open-meteo.com/en/docs',
    'Modeled city temperatures and recent station observations, sampled by geographic cell. Colors interpolate nearby readings.',
  ],
  air: [
    3600,
    'Open-Meteo · CAMS',
    'https://open-meteo.com/en/docs/air-quality-api',
    'Modeled hourly US AQI at up to 216 cities. Shading near cities is interpolated.',
  ],
  jobs: [
    900,
    'Job boards',
    'https://developers.greenhouse.io/job-board.html',
    'Current public listings. Listings may close between checks. Unmapped and remote roles remain searchable.',
  ],
  infrastructure: [
    86400,
    'OurAirports',
    'https://ourairports.com/data/',
    'Scheduled large airports. Reference locations, no flight status.',
  ],
  statistics: [
    86400,
    'Our World in Data',
    'https://github.com/owid/energy-data',
    'Annual energy and population series from Ember, Energy Institute, UN and other providers. Latest available year varies by country.',
  ],
}
