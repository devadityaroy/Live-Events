# Orbital

Explore a WebGL Earth with 17 layers, place search, local event timelines, country comparisons and dated satellite imagery. React runs in the browser. Node serves the app and retrieves the feeds.

## Run locally

Use Node 22.12+ and npm. From the project directory, run `npm ci` and then `npm run dev` for development. For the production build, run `npm run build && npm start` and open [Orbital](http://127.0.0.1:3000/). Set HOST and PORT to change the binding. Keep dist/, public/, server/, shared/ and dependencies together. A static copy of dist/ lacks the feed server.

- `npm test` checks source parsing, review and expiry handling, replay, location matching, search and freshness.
- `npm run snapshot` exports the latest feed responses for inspection to .data/snapshots/. The app never serves these exports.
- `python3 scripts/reference.py` rebuilds city and country search data and bundled reference files. Set DATA_CACHE to an empty directory for fresh downloads. Run `python3 scripts/zones.py` to regenerate the NWS forecast zone lookup from the pinned archive, or pass a newer zone ZIP as its first argument. Run `python3 scripts/boundaries.py` for country outlines and the density extract. The committed extract uses 2026 estimates. Keep the year in shared/maps.js and credits in sync when regenerating. Rebuild and restart after reference changes.

## Explore

Drag, zoom or rotate Earth. Use Ctrl/Command K to search places, events and employers. Open **More layers** to browse every result, including overlapping points and records without reliable coordinates. Switches control what appears on the globe. Choose **Spectate events** to travel between reports, or select an individual marker. The rings, particles, trails, tint and lighting highlight the selection. They do not measure the extent or intensity of a hazard.

Use the UTC timeline for hourly steps over 24 hours or daily steps over 7, 14 or 30 days. Replay draws from the records the providers still return. It trims future observations from tracks and applies published closures. Earlier revisions of a report may be unavailable. Jobs, cameras, current weather and warnings, air quality and reference layers return at **Now**. Country details offer separate annual comparisons. The satellite comparison requests dated NASA images for the same area. Clouds, polar darkness and coverage gaps can obscure them.

### Color maps and tours

Select **Temp**, **Air**, **People**, **Power** or **Aurora** to isolate a color map. Click the active mode again to restore the other layers. The temperature and AQI fields use distance-weighted interpolation with a finite radius near sampled locations. Uncovered areas are unshaded. Selecting the field opens the nearest sampled location. People uses national estimates of people per square kilometer. Power shows each country's latest annual renewable share of electricity. Aurora shows the modeled probability and valid time. A low probability or daylight can prevent a sighting.

Spectate events opens World highlights. Choose Latest reports, Fire watch, Storms & skies, Polar lights & ice, People & power, Public cameras or Enabled layers from the tour menu. The world tour includes categories outside the default pin set. Pause and Next work on individual stops.

### Feed selection

Matching international events compete by observation or revision time and source identifier. A newer closure removes the marker. Updates follow the same event into the detail panel when the preferred provider changes. In the current view, older EONET records move to standby if another source in their category has newer observations and the EONET observation is over 48 hours old (eight days for weekly ice positions). Independently issued regional notices can describe the same event, especially where no shared ID exists. The current time and replay remain distinct. The layer list uses Now for current-only coverage in replay, an ellipsis during loading, and a dash if no provider is available.

Every ten minutes the server checks the latest global thermal observations from [Esri VIIRS](https://www.arcgis.com/home/item.html?id=dece90af1a0242dcbf0ca36d30276aa3) and FIRMS MODIS and NOAA-20. It selects the freshest global feed by actual acquisition time and includes recent regional [INPE](https://data.inpe.br/queimadas/portal/pages/secao_downloads/dados-abertos/) detections separately. Esri redistributes NASA data. This gives an alternate delivery path, while INPE supplies separate satellite observations. Live detections age out after 24 hours. **Data sources** shows the providers and dates. Source switching applies where comparable sources exist. A single-source layer with no fresh data can still be delayed or unavailable.

## Feed coverage

**Data sources** separates connection status and check time from publisher timestamps. The intervals below are request schedules while the app is running. Upstream publication times, network delays and background tab throttling affect when changes arrive. Use local authorities for emergency guidance.

| Provider | Check interval | Coverage |
| --- | --- | --- |
| [USGS](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php) | 1 min | All reported earthquake magnitudes for the past day, M2.5+ for the rest of the month. The catalog provides origin, revisions and review status. Shaking duration is unavailable. |
| [NOAA NWS](https://www.weather.gov/documentation/services-web-alerts) | 1 min | US severe and extreme warnings with source expiry times. Pins use approximate polygon centers or a matched forecast zone. |
| [GDACS](https://www.gdacs.org/xml/rss.xml) | 3 min | Global wildfire, flood, drought, cyclone and volcano bulletins. A current bulletin alone cannot establish that a hazard continues. |
| [NASA EONET](https://eonet.gsfc.nasa.gov/docs/v3) | 5 min | Dated natural events and closures over 30 days, including sea ice. Polygon centers are approximate. |
| [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov/active_fire/) | 10 min | Selected high-confidence MODIS or VIIRS global file plus regional satellite heat observations. Industrial sources can also generate heat. |
| [Open-Meteo](https://open-meteo.com/en/docs) and [CAMS](https://open-meteo.com/en/docs/air-quality-api) | 10 min weather, 1 h air | Weather in 54 cities and modeled air quality in up to 216 cities. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). |
| [NOAA Aviation Weather Center](https://aviationweather.gov/data/api/) | 10 min METAR, 3 min SIGMET | Recent station temperatures sampled in 1.5° cells and international aviation warnings for storms, volcanic ash and other hazards. |
| [NSW RFS](https://www.rfs.nsw.gov.au/fire-information/fires-near-me) and [NIFC WFIGS](https://services3.arcgis.com/T4QMspbfLg3qTGWY/arcgis/rest/services/WFIGS_Incident_Locations_Current/FeatureServer/0) | 5 min | Regional bush, grass and wildland fire incident reports. |
| [USGS HANS](https://volcanoes.usgs.gov/hans-public/) | 15 min | Elevated US volcano notices. |
| [US National Ice Center](https://usicecenter.gov/Products/AntarcIcebergs) | 6 h | Weekly Antarctic iceberg positions. |
| [NOAA SWPC](https://www.swpc.noaa.gov/products/aurora-30-minute-forecast) | 5 min | OVATION polar aurora forecast with peaks in 20° longitude sectors. |
| Public webcams | 1 min | Refreshable images from [Singapore LTA](https://data.gov.sg/datasets/d_6cdb6b405b25aaaacbaf7689bcc6fae0/view), [DriveBC](https://www.drivebc.ca/), [TfL](https://tfl.gov.uk/traffic/status/), [Fintraffic](https://www.digitraffic.fi/en/road-traffic/) and [GeoNet](https://www.geonet.org.nz/volcano/cameras). Frame timing and availability vary. Volcano pins identify the approximate target. |
| Job boards | 15 min | Selected public searches and employer feeds described below. |
| [OurAirports](https://ourairports.com/data/) | Daily | Large airports with scheduled service. |
| [Our World in Data](https://github.com/owid/energy-data) | Daily | Annual population and electricity series from Ember, Energy Institute, UN and others. Latest available year and terms vary by series. |

Feed definitions live in shared/sources.js. The server warms feeds on startup and coalesces concurrent requests to /api/feed/{key}. If a refresh fails, a previous result younger than two check intervals may appear with an offline flag and its original timestamp. The disk cache is in .data/current/. Bundled country and airport data are labeled as saved references when used. Missing event data stays unavailable.

## Jobs and addresses

Coverage includes seven employers via [Greenhouse](https://developers.greenhouse.io/job-board.html), six via [SmartRecruiters](https://dev.smartrecruiters.com/) with up to 100 posts each, public [LinkedIn](https://www.linkedin.com/jobs/) engineering searches in India, the US and UK, and [Wellfound](https://wellfound.com/jobs) software engineering searches in India and the US. Employer boards span multiple countries and job families. Public search access and markup may change. Check the original posting before applying.

Filter for published addresses in Jobs. A pin can represent supplied coordinates or an approximate city center, including the first city on a multi-location posting. A published street address opens separately in Maps. Remote and unlocated roles remain searchable.

[Naukri](https://www.naukri.com/) search links work independently of imports. Direct access to listing data was blocked during setup. To enable pins, set NAUKRI_FEED_URL on the server to an authorized JSON adapter endpoint and restart. The adapter must return an object with a jobs array. Each entry requires id, company, title and an HTTPS Naukri posting url. Optional fields include postedAt and expiresAt as ISO timestamps, active, location, address, numeric lat and lon, and remote. Inactive and expired posts are skipped. This is Orbital's adapter format. No Naukri credentials are included.

Review provider usage, redistribution and attribution requirements before operating a public deployment.

## Map and search credits

- [GeoNames](https://download.geonames.org/export/dump/) cities15000 under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) and [mledoze countries](https://github.com/mledoze/countries) under ODbL supply search and reference points. Derived files are public/cities.json and public/reference.json.
- [Solar System Scope](https://www.solarsystemscope.com/textures/) supplies the NASA-based Earth, cloud and night textures under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Night and cloud textures were resized. The globe uses a fixed composite. [NASA GIBS](https://nasa-gibs.github.io/gibs-api-docs/access-basics/) supplies dated MODIS Terra true-color images on demand.

- [Natural Earth](https://www.naturalearthdata.com/) 1:50m country polygons supply land masks and choropleth boundaries. [OWID population density](https://ourworldindata.org/grapher/population-density) supplies the separate dated density extract. National totals can have a different reference year.
- For event details the browser requests satellite imagery near the report location and date. Sources include [EUMETSAT and NASA GeoColour](https://view.eumetsat.int/productviewer/productDetails/mtg_fd%3Argb_geocolour?v=default), Meteosat Indian Ocean, and NASA GIBS imagery from GOES, Himawari infrared, NOAA-20 and Terra. The panel labels the image separately. It can show an earlier date, clouds or a regional view without the reported phenomenon. The viewer skips blank frames.
