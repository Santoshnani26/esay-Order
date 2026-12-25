export const CITIES = [
  "Bengaluru",
  "Mumbai",
  "Delhi",
  "Hyderabad",
  "Chennai",
  "Pune",
] as const;

export type SupportedCity = (typeof CITIES)[number];

export const CITY_COORDS: Record<string, { lat: number; lng: number; defaultAddress: string }> = {
  Bengaluru: { lat: 12.9784, lng: 77.6408, defaultAddress: "12th Main, Indiranagar, Bengaluru" },
  Mumbai: { lat: 19.076, lng: 72.8777, defaultAddress: "Pali Hill, Bandra West, Mumbai" },
  Delhi: { lat: 28.6139, lng: 77.209, defaultAddress: "Connaught Place, New Delhi" },
  Hyderabad: { lat: 17.4239, lng: 78.4738, defaultAddress: "Jubilee Hills Rd 36, Hyderabad" },
  Chennai: { lat: 13.0418, lng: 80.2341, defaultAddress: "T. Nagar, Chennai" },
  Pune: { lat: 18.5204, lng: 73.8567, defaultAddress: "Koregaon Park, Pune" },
};

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function travelMinutes(
  userLat: number,
  userLng: number,
  restLat: number,
  restLng: number
): number {
  const km = haversineKm(userLat, userLng, restLat, restLng);
  // ~3.5 min/km in Indian metro traffic + 4 min pickup/handoff, capped sensibly
  return Math.max(6, Math.min(35, Math.round(km * 3.2 + 4)));
}

export function deliveryEtaMinutes(
  prepMinutes: number,
  userLat: number,
  userLng: number,
  restLat: number,
  restLng: number
): number {
  return prepMinutes + travelMinutes(userLat, userLng, restLat, restLng);
}
