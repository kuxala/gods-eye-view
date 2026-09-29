import { IRAN_WAR_EVENT_PLACES } from '../../data/iranWarEventPlaces.js';
import { normDate, normTitle } from './source.js';

// Site precision -> the fork's H/A/U codes (U renders hollow).
const PRECISION_CODES = Object.freeze({ exact: 'H', approx: 'A', region: 'U' });

/** Site place {name, lat, lon, precision, kind?} -> fork place {name, at, c, kind?}; null if unusable. */
function toForkPlace(place) {
  if (!place || !Number.isFinite(place.lat) || !Number.isFinite(place.lon)) return null;
  return {
    name: String(place.name || ''),
    at: [place.lat, place.lon],
    c: PRECISION_CODES[place.precision] || 'U',
    ...(place.kind ? { kind: place.kind } : {}),
  };
}

/**
 * Resolve a timeline row's pins. Site rows that carry `places` (spec 00) win —
 * `places: []` means "not placeable", not "unplaced". Older rows fall back to
 * the frozen IRAN_WAR_EVENT_PLACES table (date + title-prefix match).
 * Returns null when the row cannot be placed at all.
 */
export function resolveRowPlaces(row) {
  if (Array.isArray(row.places)) {
    return {
      key: row.id || `${normDate(row.date)}:${normTitle(row.title)}`,
      kind: row.kind || 'unattributed',
      places: row.places.map(toForkPlace).filter(Boolean),
    };
  }
  const rowDate = normDate(row.date);
  const rowTitle = normTitle(row.title);
  const entry = IRAN_WAR_EVENT_PLACES.find(
    (candidate) =>
      normDate(candidate.date) === rowDate &&
      rowTitle.startsWith(normTitle(candidate.title)),
  );
  if (!entry) return null;
  return {
    key: `${rowDate}:${normTitle(entry.title)}`,
    kind: entry.kind,
    places: entry.places,
  };
}
