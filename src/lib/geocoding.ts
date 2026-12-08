export interface Coordinates {
  latitude: number;
  longitude: number;
}

const STORAGE_KEY = 'tripsplit_geocoding_cache_v1';
const NOMINATIM_TIMEOUT_MS = 3000;
const MAX_STORED_RESULTS = 200;

const POPULAR_CITIES: Record<string, Coordinates> = {
  delhi: { latitude: 28.6139, longitude: 77.209 },
  mumbai: { latitude: 19.076, longitude: 72.8777 },
  bengaluru: { latitude: 12.9716, longitude: 77.5946 },
  bangalore: { latitude: 12.9716, longitude: 77.5946 },
  chennai: { latitude: 13.0827, longitude: 80.2707 },
  kolkata: { latitude: 22.5726, longitude: 88.3639 },
  hyderabad: { latitude: 17.385, longitude: 78.4867 },
  pune: { latitude: 18.5204, longitude: 73.8567 },
  jaipur: { latitude: 26.9124, longitude: 75.7873 },
  udaipur: { latitude: 24.5854, longitude: 73.7125 },
  jodhpur: { latitude: 26.2389, longitude: 73.0243 },
  pushkar: { latitude: 26.4897, longitude: 74.5511 },
  ajmer: { latitude: 26.4499, longitude: 74.6399 },
  goa: { latitude: 15.4909, longitude: 73.8278 },
  panaji: { latitude: 15.4909, longitude: 73.8278 },
  manali: { latitude: 32.2396, longitude: 77.1887 },
  shimla: { latitude: 31.1048, longitude: 77.1734 },
  rishikesh: { latitude: 30.0869, longitude: 78.2676 },
  leh: { latitude: 34.1526, longitude: 77.5771 },
  srinagar: { latitude: 34.0837, longitude: 74.7973 },
  patna: { latitude: 25.5941, longitude: 85.1376 },
  varanasi: { latitude: 25.3176, longitude: 82.9739 },
  agra: { latitude: 27.1767, longitude: 78.0081 },
  kochi: { latitude: 9.9312, longitude: 76.2673 },
  munnar: { latitude: 10.0889, longitude: 77.0595 },
  ooty: { latitude: 11.4102, longitude: 76.695 },
  darjeeling: { latitude: 27.036, longitude: 88.2627 },
  gangtok: { latitude: 27.3389, longitude: 88.6065 },
  shillong: { latitude: 25.5788, longitude: 91.8933 },
  pondicherry: { latitude: 11.9416, longitude: 79.8083 },
  puducherry: { latitude: 11.9416, longitude: 79.8083 },
  mysuru: { latitude: 12.2958, longitude: 76.6394 },
  mysore: { latitude: 12.2958, longitude: 76.6394 },
  hampi: { latitude: 15.335, longitude: 76.46 },
  amritsar: { latitude: 31.634, longitude: 74.8723 },
  chandigarh: { latitude: 30.7333, longitude: 76.7794 },
  ahmedabad: { latitude: 23.0225, longitude: 72.5714 },
  lucknow: { latitude: 26.8467, longitude: 80.9462 },
  indore: { latitude: 22.7196, longitude: 75.8577 },
  bhopal: { latitude: 23.2599, longitude: 77.4126 },
  nagpur: { latitude: 21.1458, longitude: 79.0882 },
  surat: { latitude: 21.1702, longitude: 72.8311 },
  nashik: { latitude: 19.9975, longitude: 73.7898 },
  haridwar: { latitude: 29.9457, longitude: 78.1642 },
  dehradun: { latitude: 30.3165, longitude: 78.0322 },
  dharamshala: { latitude: 32.219, longitude: 76.3234 },
  kullu: { latitude: 31.9579, longitude: 77.1095 },
  kanyakumari: { latitude: 8.0883, longitude: 77.5385 },
  madurai: { latitude: 9.9252, longitude: 78.1198 },
  tiruchirappalli: { latitude: 10.7905, longitude: 78.7047 },
  thiruvananthapuram: { latitude: 8.5241, longitude: 76.9366 },
  visakhapatnam: { latitude: 17.6868, longitude: 83.2185 },
  bhubaneswar: { latitude: 20.2961, longitude: 85.8245 },
  guwahati: { latitude: 26.1445, longitude: 91.7362 },
  bangkok: { latitude: 13.7563, longitude: 100.5018 },
  singapore: { latitude: 1.3521, longitude: 103.8198 },
  dubai: { latitude: 25.2048, longitude: 55.2708 },
  london: { latitude: 51.5072, longitude: -0.1276 },
  paris: { latitude: 48.8566, longitude: 2.3522 },
  'new york': { latitude: 40.7128, longitude: -74.006 },
  tokyo: { latitude: 35.6762, longitude: 139.6503 },
  bali: { latitude: -8.4095, longitude: 115.1889 },
  kathmandu: { latitude: 27.7172, longitude: 85.324 },
  colombo: { latitude: 6.9271, longitude: 79.8612 },
  istanbul: { latitude: 41.0082, longitude: 28.9784 },
  rome: { latitude: 41.9028, longitude: 12.4964 },
  barcelona: { latitude: 41.3874, longitude: 2.1686 },
  amsterdam: { latitude: 52.3676, longitude: 4.9041 },
  sydney: { latitude: -33.8688, longitude: 151.2093 },
  'hong kong': { latitude: 22.3193, longitude: 114.1694 },
};

const memoryCache = new Map<string, Coordinates>();
const inFlightLookups = new Map<string, Promise<Coordinates | null>>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCoordinates(value: unknown): value is Coordinates {
  if (!isRecord(value)) return false;
  return (
    typeof value.latitude === 'number' &&
    Number.isFinite(value.latitude) &&
    value.latitude >= -90 &&
    value.latitude <= 90 &&
    typeof value.longitude === 'number' &&
    Number.isFinite(value.longitude) &&
    value.longitude >= -180 &&
    value.longitude <= 180
  );
}

function readStoredCoordinates(cityKey: string): Coordinates | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const cache: unknown = JSON.parse(raw);
    if (!isRecord(cache)) return null;
    const coordinates = cache[cityKey];
    return isCoordinates(coordinates) ? coordinates : null;
  } catch {
    return null;
  }
}

function storeCoordinates(cityKey: string, coordinates: Coordinates): void {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    const cache = isRecord(parsed) ? parsed : {};
    cache[cityKey] = coordinates;
    const keys = Object.keys(cache);
    while (keys.length > MAX_STORED_RESULTS) {
      const oldestKey = keys.shift();
      if (oldestKey === undefined) break;
      delete cache[oldestKey];
    }
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // The in-memory cache remains available when browser storage is disabled.
  }
}

async function lookupWithNominatim(cityName: string): Promise<Coordinates | null> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), NOMINATIM_TIMEOUT_MS);
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(cityName)}`;

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) return null;

    const results: unknown = await response.json();
    if (!Array.isArray(results)) return null;
    const first: unknown = results[0];
    if (!isRecord(first) || typeof first.lat !== 'string' || typeof first.lon !== 'string') {
      return null;
    }

    const coordinates = {
      latitude: Number(first.lat),
      longitude: Number(first.lon),
    };
    return isCoordinates(coordinates) ? coordinates : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

/**
 * Resolves a city from the offline table or Nominatim, returning null on lookup failure.
 */
export async function geocodeCity(cityName: string): Promise<Coordinates | null> {
  const normalizedName = cityName.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
  if (!normalizedName) return null;

  const builtIn = Object.prototype.hasOwnProperty.call(POPULAR_CITIES, normalizedName)
    ? POPULAR_CITIES[normalizedName]
    : undefined;
  if (builtIn) {
    memoryCache.set(normalizedName, builtIn);
    return builtIn;
  }

  const cached = memoryCache.get(normalizedName) ?? readStoredCoordinates(normalizedName);
  if (cached) {
    memoryCache.set(normalizedName, cached);
    return cached;
  }

  const existingLookup = inFlightLookups.get(normalizedName);
  if (existingLookup) return existingLookup;

  const lookup = lookupWithNominatim(cityName.trim()).then((coordinates) => {
    if (coordinates) {
      memoryCache.set(normalizedName, coordinates);
      storeCoordinates(normalizedName, coordinates);
    }
    return coordinates;
  });
  inFlightLookups.set(normalizedName, lookup);

  try {
    return await lookup;
  } finally {
    inFlightLookups.delete(normalizedName);
  }
}
