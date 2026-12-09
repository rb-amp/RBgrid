/**
 * The documentation build of the demo (`REACT_APP_DEMO_DOCS=true`, `npm run build:demo-docs`): the
 * screenshots for the app's docs need screens of hub firmware the public demo may not show yet (the
 * public demo names published firmware only). Never deployed: it only feeds the docs shots.
 *
 * On the «home» site it adds: two remote nodes (one online with two points, one offline), the car
 * charger measured inside the garage sub-panel, a broker CA on mqtts, and an hour yesterday with
 * energy from a break in measurement (quality bit 12). As hub 1.2.0 it adds dynamic prices.
 */
export const demoDocs = (): boolean => process.env.REACT_APP_DEMO_DOCS === 'true';

/** The filming build (`REACT_APP_DEMO_FILM=true`, the presentation film, operator 04.12: variant A): on «home»
 *  the water heater's BASIC-UI1 answers and the heater runs its day (2 kW 06–08 and 20–22), so the Overview has no
 *  «sensors not responding» banner. Never deployed: the public demo keeps the module that stopped answering. */
export const demoFilm = (): boolean => process.env.REACT_APP_DEMO_FILM === 'true';

/**
 * A staged state for one film frame, named in the address of the filming build only (`?film=c4`;
 * VIDEO-1.2 / VIDEO-OV, operator 05.12 «цифры можно поставить»). The fixture reports a state a hub can really be in
 * (v1.3.1 rules: a reversed BASIC drops P to 0 and says `reversed`; below 1.5 % of the CT the live reading is 0);
 * the app draws its own flags and figures. Never in a deployed build.
 *   c3 / c4    Kitchen: reading 0 (both conductors in the jaw) / BASIC CT reversed (+ the hour's quality bit 11)
 *   c5         Garage on an STD-UI1 with its CT reversed: the load reads as export
 *   c8         Garage on a 100 A clamp with a ~10 W load: 0 (below the hub's floor)
 *   c9a / c9b  Car charger on a 20 A clamp: ≈ 26 A, clipping (+ bit 7) / ≈ 22 A, near the limit
 *   kettle     Kitchen: a 2 kW kettle on for 6 s of every 14 s, frames every second (a hub's pace)
 *   quiet      the water heater's module stops answering, as on the public demo
 *   free       the garage's channel not bound yet (a free channel, «Bind sensor as a point»)
 *   nodes      two remote nodes (ESP-NOW) as in the docs build: one online with two points, one offline
 *   ai         the «AI assistants» page of a hub with the API on and an assistant asking to pair (mock/demoFilmAi)
 *   esphome    an ESP32-S3 hub on 1.3.1: Settings → Hub firmware shows «Move this hub to ESPHome»
 */
export const filmState = (): string | null => {
  if (!demoFilm()) return null;
  try { return new URLSearchParams(window.location.search).get('film'); } catch { return null; }
};

/** The demo's telemetry period: 3 s; a hub pushes about every second — the kettle frames need its pace. */
export const demoTickMs = (): number => (filmState() === 'kettle' ? 1000 : 3000);

/** The hub firmware the docs build stands for: 1.2.0 (dynamic prices, mock/demoPrices); `?hub=1.1.8`
 *  gives the 1.1.8 hub the earlier frames were shot on. */
export const docsHubVersion = (): string =>
  (typeof window !== 'undefined' && /[?&]hub=1\.1\.8\b/.test(window.location.search) ? '1.1.8' : '1.2.0');
export const docsDynPrices = (): boolean => demoDocs() && docsHubVersion() === '1.2.0';

/** Hours back of the closed hour that carries the break in measurement (yesterday evening). */
export const DOCS_OUTAGE_HOURS_BACK = 20;

/** Pairing window state (the «pair» action opens it for 120 s, as on the hub). */
let pairUntil = 0;
export const docsPairing = {
  open(): void { pairUntil = Date.now() + 120_000; },
  close(): void { pairUntil = 0; },
  leftS(): number { return Math.max(0, Math.round((pairUntil - Date.now()) / 1000)); },
};
