import type { WeatherDay, WeatherLocation } from "@/data/weather";
import districtData from "@/data/bd-districts.json";

const BASE = "https://api.openweathermap.org/data/2.5";
export const WEATHER_TIMEZONE = "Asia/Dhaka";

export type WeatherPoint = {
  name: string;
  nameBn: string;
  lat: number;
  lon: number;
  division?: string;
  divisionBn?: string;
};

export type WeatherDistrict = WeatherPoint & {
  division: string;
  divisionBn: string;
  aliases: string[];
  code: string;
};

export const DISTRICTS: WeatherDistrict[] = districtData;
const normalizeDistrict = (value: string) =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s\p{P}]/gu, "");

export function resolveDistrict(name: string): WeatherDistrict | undefined {
  const normalized = normalizeDistrict(name);
  return DISTRICTS.find((district) =>
    [district.name, district.nameBn, ...district.aliases].some(
      (value) => normalizeDistrict(value) === normalized,
    ),
  );
}

// Retained for older callers; every entry uses the same district reference data.
export const CITIES = ["Dhaka", "Chittagong", "Rajshahi"].map((name) => resolveDistrict(name)!);

export type WeatherCondition = WeatherDay["condition"];
export type WeatherSlot = {
  at: number;
  temp: number;
  feelsLike: number;
  humidity: number;
  rainChance: number;
  rain: number;
  wind: number;
  gust: number | null;
  windDeg: number | null;
  condition: WeatherCondition;
  description: string;
};

export type CurrentWeather = Omit<WeatherSlot, "at" | "rainChance" | "rain"> & {
  observedAt: number;
  pressure: number | null;
  visibility: number | null;
  cloudCover: number | null;
  sunrise: number | null;
  sunset: number | null;
};

export type WeatherForecastDay = {
  date: string;
  high: number;
  low: number;
  humidity: number;
  rainChance: number;
  rain: number;
  wind: number;
  condition: WeatherCondition;
  slotCount: number;
  partial: boolean;
  from: number;
  to: number;
};

export type WeatherReport = {
  location: WeatherPoint;
  current: CurrentWeather | null;
  currentError?: string;
  forecast: WeatherForecastDay[];
  slots: WeatherSlot[];
  forecastError?: string;
  fetchedAt: number;
  forecastFrom: number | null;
  forecastTo: number | null;
  source: "OpenWeather";
};

const CONDITION_MAP: Record<string, WeatherCondition> = {
  Clear: "sunny",
  Clouds: "cloudy",
  Rain: "rainy",
  Drizzle: "rainy",
  Thunderstorm: "stormy",
  Snow: "cloudy",
  Mist: "cloudy",
  Fog: "cloudy",
  Haze: "partly_cloudy",
  Smoke: "cloudy",
  Dust: "cloudy",
  Sand: "cloudy",
  Ash: "cloudy",
  Squall: "stormy",
  Tornado: "stormy",
};

function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Weather provider returned incomplete data.");
  }
  return value as Record<string, unknown>;
}

function number(value: unknown, min = -Infinity, max = Infinity): number {
  if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
    throw new Error("Weather provider returned incomplete data.");
  }
  return value;
}

function optionalNumber(value: unknown, min = -Infinity, max = Infinity): number | null {
  return value === undefined || value === null ? null : number(value, min, max);
}

function timestamp(value: unknown): number {
  const at = number(value, 1) * 1000;
  if (!Number.isFinite(new Date(at).getTime())) {
    throw new Error("Weather provider returned an invalid timestamp.");
  }
  return at;
}

function measurements(value: unknown) {
  const item = record(value);
  const main = record(item.main);
  const wind = record(item.wind);
  const weather = Array.isArray(item.weather) ? record(item.weather[0]) : {};
  if (typeof weather.main !== "string" || !CONDITION_MAP[weather.main]) {
    throw new Error("Weather provider returned incomplete conditions.");
  }
  const cloudCover = optionalNumber(record(item.clouds ?? {}).all, 0, 100);
  const gust = optionalNumber(wind.gust, 0);
  return {
    item,
    main,
    cloudCover,
    values: {
      temp: number(main.temp, -100, 80),
      feelsLike: number(main.feels_like, -120, 100),
      humidity: number(main.humidity, 0, 100),
      wind: Math.round(number(wind.speed, 0) * 3.6 * 10) / 10,
      gust: gust === null ? null : Math.round(gust * 3.6 * 10) / 10,
      windDeg: optionalNumber(wind.deg, 0, 360),
      condition:
        weather.main === "Clouds" && cloudCover !== null && cloudCover <= 50
          ? ("partly_cloudy" as const)
          : CONDITION_MAP[weather.main],
      description: typeof weather.description === "string" ? weather.description : weather.main,
    },
  };
}

export function parseCurrentWeather(value: unknown): CurrentWeather {
  const { item, main, cloudCover, values } = measurements(value);
  const sys = record(item.sys ?? {});
  const visibility = optionalNumber(item.visibility, 0);
  return {
    ...values,
    observedAt: timestamp(item.dt),
    pressure: optionalNumber(main.pressure, 0),
    visibility: visibility === null ? null : visibility / 1000,
    cloudCover,
    sunrise: sys.sunrise == null ? null : timestamp(sys.sunrise),
    sunset: sys.sunset == null ? null : timestamp(sys.sunset),
  };
}

export function parseForecastSlots(value: unknown): WeatherSlot[] {
  const response = record(value);
  if (!Array.isArray(response.list) || !response.list.length) {
    throw new Error("Weather provider returned an empty forecast.");
  }
  const slots = response.list.map((raw) => {
    const { item, values } = measurements(raw);
    return {
      ...values,
      at: timestamp(item.dt),
      rainChance: Math.round(number(item.pop, 0, 1) * 100),
      // OpenWeather omits precipitation objects when no precipitation is forecast.
      rain: item.rain == null ? 0 : number(record(item.rain)["3h"], 0),
    };
  });
  return [...new Map(slots.map((slot) => [slot.at, slot])).values()].sort((a, b) => a.at - b.at);
}

const dhakaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: WEATHER_TIMEZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function weatherDate(at: number): string {
  return dhakaDate.format(at);
}

export function aggregateWeatherDays(slots: WeatherSlot[]): WeatherForecastDay[] {
  const groups = new Map<string, WeatherSlot[]>();
  for (const slot of [...slots].sort((a, b) => a.at - b.at)) {
    const date = weatherDate(slot.at);
    const group = groups.get(date) ?? [];
    group.push(slot);
    groups.set(date, group);
  }
  return [...groups.entries()].map(([date, items]) => {
    const counts = new Map<WeatherCondition, number>();
    for (const item of items) counts.set(item.condition, (counts.get(item.condition) ?? 0) + 1);
    const condition = [...counts].sort((a, b) => b[1] - a[1])[0][0];
    const first = items[0].at;
    const last = items.at(-1)!.at;
    return {
      date,
      high: Math.max(...items.map((item) => item.temp)),
      low: Math.min(...items.map((item) => item.temp)),
      humidity: Math.round(items.reduce((sum, item) => sum + item.humidity, 0) / items.length),
      rainChance: Math.max(...items.map((item) => item.rainChance)),
      rain: Math.round(items.reduce((sum, item) => sum + item.rain, 0) * 100) / 100,
      wind: Math.max(...items.map((item) => item.wind)),
      condition,
      slotCount: items.length,
      partial: items.length !== 8 || last - first !== 21 * 60 * 60 * 1000,
      from: first,
      to: last,
    };
  });
}

async function requestWeather(
  endpoint: "weather" | "forecast",
  point: WeatherPoint,
  signal: AbortSignal,
): Promise<unknown> {
  const apiKey = import.meta.env.VITE_OPENWEATHER_API_KEY as string | undefined;
  if (!apiKey) throw new Error("Weather service is not configured.");
  const query = new URLSearchParams({
    lat: String(point.lat),
    lon: String(point.lon),
    appid: apiKey,
    units: "metric",
  });
  let response: Response;
  try {
    response = await fetch(`${BASE}/${endpoint}?${query}`, { signal });
  } catch {
    throw new Error(
      signal.aborted
        ? "Weather request was interrupted or timed out."
        : "Could not reach the weather service.",
    );
  }
  if (!response.ok) throw new Error(`Weather service returned HTTP ${response.status}.`);
  try {
    return await response.json();
  } catch {
    throw new Error("Weather service returned an invalid response.");
  }
}

export async function fetchDetailedWeather(
  location: WeatherPoint,
  signal?: AbortSignal,
): Promise<WeatherReport> {
  number(location.lat, -90, 90);
  number(location.lon, -180, 180);
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener("abort", cancel, { once: true });
  const timeout = setTimeout(cancel, 15_000);
  try {
    const [current, forecast] = await Promise.allSettled([
      requestWeather("weather", location, controller.signal).then(parseCurrentWeather),
      requestWeather("forecast", location, controller.signal).then(parseForecastSlots),
    ]);
    if (signal?.aborted) throw new DOMException("Weather request cancelled.", "AbortError");
    if (current.status === "rejected" && forecast.status === "rejected") {
      throw new Error("Weather is unavailable for this location. Please try again.");
    }
    const slots = forecast.status === "fulfilled" ? forecast.value : [];
    return {
      location,
      current: current.status === "fulfilled" ? current.value : null,
      currentError: current.status === "rejected" ? String(current.reason.message) : undefined,
      forecast: aggregateWeatherDays(slots),
      slots,
      forecastError: forecast.status === "rejected" ? String(forecast.reason.message) : undefined,
      fetchedAt: Date.now(),
      forecastFrom: slots[0]?.at ?? null,
      forecastTo: slots.at(-1)?.at ?? null,
      source: "OpenWeather",
    };
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", cancel);
  }
}

const generalAdvice = {
  en: "Check local field conditions and the forecast before planning farm work. This is not a crop-specific recommendation.",
  bn: "খামারের কাজের আগে স্থানীয় মাঠের অবস্থা ও পূর্বাভাস দেখুন। এটি ফসলভিত্তিক পরামর্শ নয়।",
};

export async function fetchWeather(point: WeatherPoint): Promise<WeatherLocation> {
  const report = await fetchDetailedWeather(point);
  if (!report.current) throw new Error("Current weather is unavailable for this location.");
  return {
    name: point.name,
    nameBn: point.nameBn,
    current: report.current,
    forecast: report.forecast.map((day) => ({
      ...day,
      day: new Intl.DateTimeFormat("en-BD", {
        weekday: "short",
        timeZone: WEATHER_TIMEZONE,
      }).format(day.from),
      date: new Intl.DateTimeFormat("en-BD", {
        month: "short",
        day: "numeric",
        timeZone: WEATHER_TIMEZONE,
      }).format(day.from),
      advice: generalAdvice.en,
      adviceBn: generalAdvice.bn,
    })),
  };
}

export type DistrictWeather = {
  temp: number;
  humidity: number;
  condition: WeatherCondition;
  advice: string;
  adviceBn: string;
  observedAt?: number;
  fetchedAt?: number;
};

const districtCache = new Map<string, { ts: number; data: DistrictWeather }>();

export async function fetchWeatherByDistrict(name: string): Promise<DistrictWeather> {
  const district = resolveDistrict(name);
  if (!district) throw new Error("This district is not in the Bangladesh location directory.");
  const cached = districtCache.get(district.name);
  if (cached && Date.now() - cached.ts < 10 * 60 * 1000) return cached.data;
  const report = await fetchDetailedWeather(district);
  if (!report.current) throw new Error("Current weather is unavailable for this district.");
  const out: DistrictWeather = {
    temp: report.current.temp,
    humidity: report.current.humidity,
    condition: report.current.condition,
    advice: generalAdvice.en,
    adviceBn: generalAdvice.bn,
    observedAt: report.current.observedAt,
    fetchedAt: report.fetchedAt,
  };
  districtCache.set(district.name, { ts: Date.now(), data: out });
  return out;
}
