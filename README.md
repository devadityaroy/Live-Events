<p align="center">
  <img src="Media/annotated_image.png" alt="Earth Orbit" width="100%">
</p>


# Orbital

A live global monitor on an interactive 3D Earth. Orbital brings earthquakes, storms, wildfires, flights, ships, satellites, news, markets and more into one browser dashboard, with a timeline to replay what happened.

Built with React, WebGL and a small Node server. **No API keys are needed.**

## Features

**Globe and map**
- Switch between a 3D globe and a flat map, and jump to a region.
- Six Earth styles: Satellite, Night lights, Daylight, Atlas, Orbital and Sunlight.
- 69 data layers, with presets for Overview, Tech, Finance, Commodities, Energy, Climate and Good news.
- Color maps for temperature, air quality, population density, renewable electricity and aurora forecast.

**Events and time**
- Timeline covering 24 hours, or 7, 14 or 30 days, with playback.
- **Spectate events** flies between reports automatically: world highlights, latest reports, fire watch, storms, polar lights, cameras and more.
- Each location has a local timeline (50 to 2,000 km radius), a satellite view of the area and a before/after NASA image comparison.
- Upcoming satellite passes over a selected point.

**News, markets and countries**
- Headlines from world, regional and specialist publishers, pinned to the places they mention.
- Keyword alerts and saved stories.
- Indices, stocks, commodities, FX, rates and crypto with a watchlist, plus Polymarket predictions.
- Country comparisons using World Bank and Our World in Data figures.
- Supply chain view with major maritime chokepoints.

**Also included**
- Public webcams, live TV channels and a job listings layer (beta).
- Search across places, events, layers, tickers and jobs.
- Saved views, and JSON export of layers, news and markets.

Preferences, alerts, watchlists and saved items stay in your browser's local storage. There are no accounts.

## Getting started

You need **Node.js 22.12 or newer**, npm and a browser with WebGL.

```bash
git clone https://github.com/devadityaroy/Live-Events.git
cd Live-Events
npm ci
npm run dev
```

Open the address Vite prints, usually http://localhost:5173.

### Production

```bash
npm run build
npm start
```

Open http://127.0.0.1:3000.

To deploy, keep `dist/`, `public/`, `server/`, `shared/`, `package.json` and the installed dependencies together. Hosting `dist/` alone as a static site will not work, because the live data comes from the Node server.

### Configuration

All settings are optional environment variables.

| Variable | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | Port for `npm start` |
| `HOST` | `127.0.0.1` | Set to `0.0.0.0` to allow access from other devices |
| `NAUKRI_FEED_URL` | unset | Your own authorized Naukri job adapter ([format](#naukri-adapter)) |

```bash
PORT=8080 HOST=0.0.0.0 npm start
```

### Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server with live feeds |
| `npm run build` | Build the front end into `dist/` |
| `npm start` | Serve the build and the feed API |
| `npm run preview` | Preview the build with Vite |
| `npm test` | Run the test suite |
| `npm run snapshot` | Save current feed responses to `.data/snapshots/` for inspection |

## Using Orbital

| Action | How |
| --- | --- |
| Rotate and zoom | Drag, scroll or pinch |
| Search | `Ctrl K` or `⌘ K` |
| Close a panel | `Esc` |
| Browse a layer | **All layers**, then the arrow beside it |
| Replay events | Drag the timeline or press play |
| Check data freshness | **LIVE** indicator at the top (**Data sources**) |

Replay is built from what providers still publish, so earlier versions of a report may be missing. Some layers, such as jobs, cameras and current weather, are only available at **Now**.

## How it works

```mermaid
flowchart LR
  A[Public data providers] --> B[Node feed server]
  B <--> C[(.data/current cache)]
  B -->|/api/feed/name| D[React app]
  E[Bundled reference data] --> D
  D --> F[WebGL globe]
```

- The server fetches, parses and normalizes 39 feeds, served at `/api/feed/{name}`.
- Each feed has its own refresh interval. Concurrent requests for a feed share one upstream fetch.
- If a refresh fails, a recent cached result is served and marked offline.
- On startup, `npm start` warms all feeds in the background. Some large datasets take a while to appear.

## Data sources

Intervals are how often each feed is refreshed while the app is in use. Providers may publish less often.

| Category | Providers | Refresh |
| --- | --- | --- |
| Earthquakes | [USGS](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php) | 1 min |
| Weather alerts | [NOAA NWS](https://www.weather.gov/documentation/services-web-alerts) (US), [Environment Canada](https://weather.gc.ca/) | 1 to 5 min |
| Disasters and natural events | [GDACS](https://www.gdacs.org/xml/rss.xml), [NASA EONET](https://eonet.gsfc.nasa.gov/docs/v3) | 3 to 5 min |
| Fires and heat | [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov/active_fire/), Esri VIIRS, INPE, NSW RFS, NIFC WFIGS | 5 to 10 min |
| Volcanoes and ice | [USGS HANS](https://volcanoes.usgs.gov/hans-public/), [US National Ice Center](https://usicecenter.gov/) | 15 min to 6 h |
| Weather and air quality | [Open-Meteo](https://open-meteo.com/), CAMS, NOAA METAR | 10 min to 1 h |
| Aurora and aviation hazards | NOAA SWPC, [NOAA Aviation Weather Center](https://aviationweather.gov/) | 3 to 5 min |
| Aircraft | [adsb.lol](https://www.adsb.lol/), [OpenSky Network](https://opensky-network.org/) | 1 to 15 min |
| Vessels and satellites | [Fintraffic AIS](https://www.digitraffic.fi/en/marine-traffic/), [CelesTrak](https://celestrak.org/) | 1 min |
| News | Publisher RSS and Atom feeds, Google News | 90 s to 3 min |
| Markets | [Yahoo Finance](https://finance.yahoo.com/), [Polymarket](https://polymarket.com/) | 2 to 5 min |
| Health, internet and radiation | [WHO](https://www.who.int/emergencies/disease-outbreak-news), [IODA](https://ioda.inetintel.cc.gatech.edu/), [Safecast](https://safecast.org/) | 5 min to 1 h |
| Roads, rivers and space launches | DriveBC, Water Survey of Canada, [The Space Devs](https://thespacedevs.com/) | 5 min to 1 h |
| Webcams | Singapore LTA, DriveBC, Transport for London, Fintraffic, GeoNet | 1 min |
| Jobs | Greenhouse, SmartRecruiters, LinkedIn, Wellfound | 15 min |
| Infrastructure | OurAirports, PeeringDB, TeleGeography cables, Natural Earth ports, WRI power plants | Daily |
| Country statistics | [World Bank](https://data.worldbank.org/), [Our World in Data](https://github.com/owid/energy-data) | Daily |

### Coverage limits

- Vessel positions cover Finnish waters only, and road events cover British Columbia only.
- Live flights cover selected regions and military aircraft. The global view is a 15-minute snapshot.
- News locations are matched from headline text, so pins are approximate.
- Color maps for temperature and air quality are estimates interpolated around sampled locations.
- Power plant data is a historical reference and does not show current operating status.
- Highlight rings and effects mark a selection. They do not show the size of a hazard.

> **Orbital is not an emergency warning system.** Follow your local authorities.

## Jobs

The jobs layer collects public listings from selected Greenhouse and SmartRecruiters employers, and from LinkedIn and Wellfound search pages. Page changes or access restrictions can break these sources. Check the original posting before applying.

### Naukri adapter

Orbital links out to Naukri search by default. To show Naukri jobs on the globe, set `NAUKRI_FEED_URL` to an authorized JSON endpoint that returns `{ "jobs": [...] }`.

- **Required:** `id`, `company`, `title` and `url` (an HTTPS naukri.com link)
- **Optional:** `postedAt`, `expiresAt`, `active`, `location`, `address`, `lat`, `lon`, `remote`

## Project structure

```
src/       React UI, WebGL globe and shader, markers, panels
server/    HTTP server, feed fetchers and parsers, caching
shared/    Feed definitions and color scales used by both sides
public/    Earth textures, boundaries, cities and reference data
scripts/   Python scripts that rebuild reference data
tests/     Node test runner suites
```

## Updating reference data

These need Python 3 (standard library only). Run them from the project root, then rebuild and restart.

| Script | Rebuilds |
| --- | --- |
| `python3 scripts/reference.py` | City search, countries and airports |
| `python3 scripts/boundaries.py` | Country outlines and population density |
| `python3 scripts/zones.py` | NWS forecast zone lookup |

`reference.py` reuses downloads in `.data/`. Set `DATA_CACHE` to an empty directory to fetch fresh copies. `zones.py` also accepts a path to a newer zone ZIP. If you regenerate density data, update the year in `shared/maps.js` and the in-app credits.

## Credits

- City data: [GeoNames](https://download.geonames.org/export/dump/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- Country data: [mledoze/countries](https://github.com/mledoze/countries), ODbL
- Earth, cloud and night textures: [Solar System Scope](https://www.solarsystemscope.com/textures/), based on NASA imagery, CC BY 4.0 (night and cloud textures resized)
- Country boundaries: [Natural Earth](https://www.naturalearthdata.com/)
- Population density: [Our World in Data](https://ourworldindata.org/grapher/population-density)
- Satellite imagery: [NASA GIBS](https://nasa-gibs.github.io/gibs-api-docs/access-basics/) and [EUMETSAT](https://view.eumetsat.int/)
- Weather and air quality: [Open-Meteo](https://open-meteo.com/), CC BY 4.0
- Traffic data: [Fintraffic Digitraffic](https://www.digitraffic.fi/), CC BY 4.0
- London cameras: Powered by TfL Open Data. Contains OS data © Crown copyright and database rights.

Before running a public deployment, review each provider's usage, redistribution and attribution terms.
