/**
 * Where the garden sits on Earth. The device's time zone names a city, so the house lands near
 * the child's own home without asking for a location. Nothing leaves the device.
 */
export interface Home { lat: number; lon: number }

const HOMES: Record<string, Home> = {
  'Europe/London': { lat: 52.2, lon: -1.2 }, 'Europe/Dublin': { lat: 53.2, lon: -7.6 },
  'Europe/Lisbon': { lat: 39.5, lon: -8.2 }, 'Europe/Madrid': { lat: 40.4, lon: -3.7 },
  'Europe/Paris': { lat: 48.2, lon: 2.3 }, 'Europe/Brussels': { lat: 50.6, lon: 4.6 },
  'Europe/Amsterdam': { lat: 52.1, lon: 5.6 }, 'Europe/Berlin': { lat: 51.5, lon: 11 },
  'Europe/Zurich': { lat: 47, lon: 8 }, 'Europe/Rome': { lat: 42.6, lon: 12.6 },
  'Europe/Copenhagen': { lat: 56, lon: 9.3 }, 'Europe/Oslo': { lat: 60.5, lon: 10 },
  'Europe/Stockholm': { lat: 59.4, lon: 16 }, 'Europe/Helsinki': { lat: 61.5, lon: 25 },
  'Europe/Warsaw': { lat: 52, lon: 20 }, 'Europe/Athens': { lat: 39.3, lon: 22 },
  'Europe/Istanbul': { lat: 40, lon: 32 }, 'Europe/Moscow': { lat: 55.7, lon: 38 },
  'America/New_York': { lat: 41, lon: -76 }, 'America/Toronto': { lat: 44.5, lon: -78.5 },
  'America/Chicago': { lat: 40.5, lon: -91 }, 'America/Denver': { lat: 39.5, lon: -105.5 },
  'America/Phoenix': { lat: 34, lon: -112 }, 'America/Los_Angeles': { lat: 37, lon: -119.5 },
  'America/Vancouver': { lat: 50.5, lon: -121 }, 'America/Halifax': { lat: 45.3, lon: -63 },
  'America/Mexico_City': { lat: 20.5, lon: -100 }, 'America/Bogota': { lat: 4.6, lon: -74 },
  'America/Lima': { lat: -11.5, lon: -75.5 }, 'America/Santiago': { lat: -33.6, lon: -70.7 },
  'America/Sao_Paulo': { lat: -22, lon: -47.5 }, 'America/Argentina/Buenos_Aires': { lat: -35.3, lon: -60 },
  'Africa/Lagos': { lat: 8, lon: 6 }, 'Africa/Nairobi': { lat: 0.4, lon: 37 },
  'Africa/Johannesburg': { lat: -27, lon: 27.5 }, 'Africa/Cairo': { lat: 29.5, lon: 31 },
  'Asia/Jerusalem': { lat: 31.5, lon: 35 }, 'Asia/Dubai': { lat: 24.5, lon: 55 },
  'Asia/Karachi': { lat: 27, lon: 68.5 }, 'Asia/Kolkata': { lat: 21, lon: 78 },
  'Asia/Dhaka': { lat: 24, lon: 90 }, 'Asia/Bangkok': { lat: 15, lon: 101 },
  'Asia/Singapore': { lat: 3, lon: 102.2 }, 'Asia/Shanghai': { lat: 31.5, lon: 117 },
  'Asia/Hong_Kong': { lat: 23.4, lon: 113.5 }, 'Asia/Manila': { lat: 15.7, lon: 120.9 },
  'Asia/Seoul': { lat: 36.6, lon: 127.8 }, 'Asia/Tokyo': { lat: 36.2, lon: 138.4 },
  'Australia/Perth': { lat: -32, lon: 117 }, 'Australia/Darwin': { lat: -14, lon: 132 },
  'Australia/Adelaide': { lat: -34, lon: 139 }, 'Australia/Brisbane': { lat: -27, lon: 152 },
  'Australia/Sydney': { lat: -33.4, lon: 149.8 }, 'Australia/Melbourne': { lat: -37, lon: 144.8 },
  'Australia/Hobart': { lat: -42.2, lon: 146.8 }, 'Pacific/Auckland': { lat: -38.3, lon: 175.8 },
};

/** The home for a time zone, or the listed one nearest in longitude to `offsetHours`. */
export function homeFor(zone: string | undefined, offsetHours: number): Home {
  const known = zone ? HOMES[zone] : undefined;
  if (known) return known;
  const lon = offsetHours * 15;
  let best: Home = HOMES['Europe/London']!;
  // Unknown zones are as likely north as south; the north has the land.
  for (const home of Object.values(HOMES)) {
    if (home.lat > 20 && Math.abs(home.lon - lon) < Math.abs(best.lon - lon)) best = home;
  }
  return best;
}

export function deviceHome(): Home {
  return homeFor(Intl.DateTimeFormat().resolvedOptions().timeZone, -new Date().getTimezoneOffset() / 60);
}
