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
