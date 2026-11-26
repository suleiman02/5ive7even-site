import {DeliveryZone} from '../types/controlSheet';

export function formatNaira(amount: number): string {
  return `₦${Math.round(amount).toLocaleString('en-NG')}`;
}

export function haversineKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Number((R * c).toFixed(2));
}

export function resolveDeliveryZone(
  distanceKm: number,
  zones: DeliveryZone[],
  maxRadiusKm: number
): {zone: DeliveryZone | null; withinRadius: boolean} {
  const sorted = [...zones].sort((a, b) => a.min_km - b.min_km);
  const highestMax =
    sorted.length > 0 ? Math.max(...sorted.map((z) => z.max_km)) : maxRadiusKm;
  const effectiveLimit = Math.min(maxRadiusKm, highestMax);

  if (distanceKm > effectiveLimit) {
    return {zone: null, withinRadius: false};
  }

  const matched = sorted.find(
    (z) => distanceKm >= z.min_km && distanceKm <= z.max_km
  );

  if (matched) {
    return {zone: matched, withinRadius: true};
  }

  if (sorted.length > 0 && distanceKm <= effectiveLimit) {
    return {zone: sorted[sorted.length - 1], withinRadius: true};
  }

  return {zone: null, withinRadius: false};
}

export const ABUJA_QUICK_AREAS = [
  {label: 'Sunday Adewusi, Dakwa', lat: 9.1185203, lng: 7.2415601},
  {label: 'Dakwa Market', lat: 9.1375, lng: 7.2695},
  {label: 'Dei-Dei', lat: 9.1108, lng: 7.2832},
  {label: 'Zuba', lat: 9.0992, lng: 7.1972},
  {label: 'Kubwa Central', lat: 9.1536, lng: 7.3269},
] as const;

export const ABUJA_SEARCH_PLACES = [
  {label: 'Dakwa · Sunday Adewusi Housing Estate', area: 'Dakwa', lat: 9.1185203, lng: 7.2415601},
  {label: 'Dakwa · Market & Zuba Corridor', area: 'Dakwa', lat: 9.1375, lng: 7.2695},
  {label: 'Dei-Dei · Building Materials / Junction', area: 'Dei-Dei', lat: 9.1108, lng: 7.2832},
  {label: 'Zuba · Zuba Junction / Fruit Market', area: 'Zuba', lat: 9.0992, lng: 7.1972},
  {label: 'Kubwa Central · F01 / Phase 4', area: 'Kubwa', lat: 9.1536, lng: 7.3269},
  {label: 'Kubwa · Arab Road / Phase 2', area: 'Kubwa', lat: 9.1604, lng: 7.3198},
  {label: 'Kubwa · PW / NYSC Junction', area: 'Kubwa', lat: 9.1565, lng: 7.3432},
  {label: 'Kubwa · Byazhin / Across', area: 'Kubwa', lat: 9.1705, lng: 7.3348},
  {label: 'Kubwa · Hamza Abdullahi Way (Phase 3)', area: 'Kubwa', lat: 9.1489, lng: 7.3235},
  {label: 'Dutse Alhaji · Sokale / Baupma', area: 'Dutse Alhaji', lat: 9.1462, lng: 7.3592},
  {label: 'Dawaki · News Engineering / Hillside', area: 'Dawaki', lat: 9.1241, lng: 7.3728},
  {label: 'Gwarinpa · 1st / 2nd Avenue', area: 'Gwarinpa', lat: 9.1099, lng: 7.4042},
  {label: 'Gwarinpa · 3rd Avenue / Setraco', area: 'Gwarinpa', lat: 9.1152, lng: 7.3924},
  {label: 'Gwarinpa · 6th / 7th Avenue', area: 'Gwarinpa', lat: 9.1021, lng: 7.3885},
  {label: 'Gwarinpa · Citec / Charly Boy', area: 'Gwarinpa', lat: 9.1186, lng: 7.4105},
  {label: 'Katampe Extension · Diplomatic Drive', area: 'Katampe', lat: 9.1072, lng: 7.4608},
  {label: 'Life Camp · Berger / Gwarinpa Link', area: 'Life Camp', lat: 9.0858, lng: 7.3955},
  {label: 'Bwari · Town / Law School Road', area: 'Bwari', lat: 9.2825, lng: 7.3788},
  {label: 'Wuse II · Aminu Kano Crescent', area: 'Wuse II', lat: 9.0765, lng: 7.4792},
] as const;

export function searchAbujaPlaces(query: string) {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  return ABUJA_SEARCH_PLACES.filter(
    (p) =>
      p.label.toLowerCase().includes(q) || p.area.toLowerCase().includes(q)
  ).slice(0, 6);
}

export function inferGpsLocationLabel(lat: number, lng: number): string {
  let nearest: {label: string; dist: number} | null = null;
  for (const spot of ABUJA_QUICK_AREAS) {
    const dist = haversineKm(lat, lng, spot.lat, spot.lng);
    if (!nearest || dist < nearest.dist) {
      nearest = {label: spot.label, dist};
    }
  }
  if (nearest && nearest.dist <= 3.0) {
    return `GPS · Near ${nearest.label} (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
  }
  return `GPS Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`;
}

export type GpsLocationResult =
  | {
      ok: true;
      lat: number;
      lng: number;
      accuracyMeters: number;
      label: string;
    }
  | {
      ok: false;
      reason: 'unsupported' | 'insecure' | 'denied' | 'timeout' | 'unavailable';
      message: string;
    };

function getSinglePosition(
  options: PositionOptions,
  hardTimeoutMs: number
): Promise<GeolocationPosition> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const guard = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      reject({code: 3, message: 'Location lookup timed out'});
    }, hardTimeoutMs);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(guard);
        resolve(pos);
      },
      (err) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(guard);
        reject(err);
      },
      options
    );
  });
}

export async function requestBrowserLocation(): Promise<GpsLocationResult> {
  if (typeof window === 'undefined' || !navigator.geolocation) {
    return {
      ok: false,
      reason: 'unsupported',
      message: 'GPS is not supported on this browser. Tap your area or search your street.',
    };
  }

  if (window.isSecureContext === false) {
    return {
      ok: false,
      reason: 'insecure',
      message: 'Live GPS requires an HTTPS connection. Tap your area or search below.',
    };
  }

  if (navigator.permissions?.query) {
    try {
      const status = await navigator.permissions.query({
        name: 'geolocation' as PermissionName,
      });
      if (status.state === 'denied') {
        return {
          ok: false,
          reason: 'denied',
          message:
            'Location permission is blocked in your browser or preview window. Allow Location access or tap your area below.',
        };
      }
    } catch {
      // Some browsers (e.g. Safari) throw on permissions.query; proceed normally
    }
  }

  const toSuccess = (pos: GeolocationPosition): GpsLocationResult => {
    const lat = pos.coords.latitude;
    const lng = pos.coords.longitude;
    return {
      ok: true,
      lat,
      lng,
      accuracyMeters: Math.round(pos.coords.accuracy || 0),
      label: inferGpsLocationLabel(lat, lng),
    };
  };

  try {
    const pos = await getSinglePosition(
      {enableHighAccuracy: true, timeout: 6000, maximumAge: 60000},
      7000
    );
    return toSuccess(pos);
  } catch (err: unknown) {
    const code =
      err && typeof err === 'object' && 'code' in err
        ? Number((err as {code?: unknown}).code)
        : 0;

    if (code === 1) {
      return {
        ok: false,
        reason: 'denied',
        message:
          'Location access was denied. Enable browser location permission or pick your area below.',
      };
    }

    // Automatic Wi-Fi / network geolocation fallback when hardware GPS times out or is unavailable
    try {
      const fallbackPos = await getSinglePosition(
        {enableHighAccuracy: false, timeout: 10000, maximumAge: 180000},
        11000
      );
      return toSuccess(fallbackPos);
    } catch (fallbackErr: unknown) {
      const fbCode =
        fallbackErr && typeof fallbackErr === 'object' && 'code' in fallbackErr
          ? Number((fallbackErr as {code?: unknown}).code)
          : 0;
      if (fbCode === 1) {
        return {
          ok: false,
          reason: 'denied',
          message:
            'Location access was denied. Enable browser location permission or pick your area below.',
        };
      }
      if (fbCode === 3) {
        return {
          ok: false,
          reason: 'timeout',
          message:
            'GPS signal timed out indoors. Pick your Abuja area below or search your street.',
        };
      }
      return {
        ok: false,
        reason: 'unavailable',
        message:
          'Your device could not determine a GPS fix right now. Tap your area or search below.',
      };
    }
  }
}

export function buildGoogleMapsSearchLink(lat: number, lng: number): string {
  return `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(4)},${lng.toFixed(4)}`;
}

export function formatOrderTimestamp(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

export function todayIsoDate(date = new Date()): string {
  const yyyy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}
