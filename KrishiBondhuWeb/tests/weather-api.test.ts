import { afterEach, expect, mock, test } from "bun:test";
import { formatChatContext } from "../src/lib/chat-context";
import { buildContext } from "../src/lib/model-api";
import {
  DISTRICTS,
  aggregateWeatherDays,
  fetchDetailedWeather,
  fetchWeatherByDistrict,
  parseCurrentWeather,
  parseForecastSlots,
  resolveDistrict,
  weatherDate,
} from "../src/lib/weather-api";

const originalFetch = globalThis.fetch;
const originalKey = process.env.VITE_OPENWEATHER_API_KEY;
afterEach(() => {
  globalThis.fetch = originalFetch;
  if (originalKey === undefined) delete process.env.VITE_OPENWEATHER_API_KEY;
  else process.env.VITE_OPENWEATHER_API_KEY = originalKey;
});

function current(temp = 21) {
  return {
    dt: Date.parse("2026-12-10T06:00:00Z") / 1000,
    main: { temp, feels_like: 20.5, humidity: 73, pressure: 1015 },
    weather: [{ main: "Clouds", description: "few clouds" }],
    wind: { speed: 5, gust: 8, deg: 180 },
    clouds: { all: 20 },
    visibility: 8000,
    sys: {
      sunrise: Date.parse("2026-12-10T00:30:00Z") / 1000,
      sunset: Date.parse("2026-12-10T11:10:00Z") / 1000,
    },
  };
}

function forecastItem(at: string, temp = 26, pop = 0.4, rain?: number) {
  return {
    ...current(temp),
    dt: Date.parse(at) / 1000,
    // Deliberately misleading: grouping must use dt and Bangladesh time.
    dt_txt: "2000-01-01 00:00:00",
    main: { ...current(temp).main, temp_min: 1, temp_max: 50 },
    pop,
    ...(rain === undefined ? {} : { rain: { "3h": rain } }),
  };
}

const point = { name: "Farm GPS", nameBn: "খামারের অবস্থান", lat: 24.1234567, lon: 90.7654321 };

test("all 64 districts have distinct reference points and the eight complete divisions", () => {
  expect(DISTRICTS).toHaveLength(64);
  expect(new Set(DISTRICTS.map((district) => district.code)).size).toBe(64);
  expect(new Set(DISTRICTS.map((district) => `${district.lat},${district.lon}`)).size).toBe(64);
  const counts: Record<string, number> = {};
  for (const district of DISTRICTS) {
    expect(district.lat).toBeGreaterThan(20);
    expect(district.lat).toBeLessThan(27);
    expect(district.lon).toBeGreaterThan(88);
    expect(district.lon).toBeLessThan(93);
    expect(district.nameBn).toMatch(/[\u0980-\u09ff]/);
    counts[district.division] = (counts[district.division] ?? 0) + 1;
    expect(resolveDistrict(district.nameBn)).toBe(district);
  }
  expect(counts).toEqual({
    Dhaka: 13,
    Chattogram: 11,
    Rajshahi: 8,
    Rangpur: 8,
    Khulna: 10,
    Barishal: 6,
    Sylhet: 4,
    Mymensingh: 4,
  });
  expect(resolveDistrict("Dhaka")?.lat).toBe(23.7115253);
  expect(resolveDistrict("Feni")?.lon).toBe(91.3840844);
});

test("saved and modern district spellings resolve without silently selecting Dhaka", async () => {
  for (const [alias, canonical] of [
    ["cumilla", "Comilla"],
    ["CHATTOGRAM", "Chittagong"],
    ["Jashore", "Jessore"],
    ["Bogra", "Bogura"],
    ["Barisal", "Barishal"],
    [" COX’S-BAZAR ", "Cox's Bazar"],
  ])
    expect(resolveDistrict(alias)?.name).toBe(canonical);
  const fetcher = mock(() => Promise.reject(new Error("should not fetch")));
  globalThis.fetch = fetcher as typeof fetch;
  expect(resolveDistrict("Not a district")).toBeUndefined();
  await expect(fetchWeatherByDistrict("Not a district")).rejects.toThrow("district");
  expect(fetcher).not.toHaveBeenCalled();
});

test("current observations preserve decimals and convert wind/visibility units", () => {
  const observation = parseCurrentWeather(current());
  expect(observation.temp).toBe(21);
  expect(observation.feelsLike).toBe(20.5);
  expect(observation.wind).toBe(18);
  expect(observation.gust).toBe(28.8);
  expect(observation.visibility).toBe(8);
  expect(observation.pressure).toBe(1015);
  expect(observation.condition).toBe("partly_cloudy");
  expect(observation.observedAt).toBe(Date.parse("2026-12-10T06:00:00Z"));
  const { visibility: _visibility, clouds: _clouds, sys: _sys, ...minimal } = current();
  const missing = parseCurrentWeather({
    ...minimal,
    wind: { speed: 1 },
    main: { temp: 20, feels_like: 20, humidity: 50 },
  });
  expect(missing.gust).toBeNull();
  expect(missing.visibility).toBeNull();
  expect(missing.cloudCover).toBeNull();
  expect(missing.sunrise).toBeNull();
  expect(missing.pressure).toBeNull();
});

test("daily grouping uses Asia/Dhaka midnight and labels incomplete periods", () => {
  const slots = parseForecastSlots({
    list: [
      forecastItem("2026-12-10T18:00:00Z", 25, 0.2, 1.25),
      forecastItem("2026-12-10T15:00:00Z", 23, 0.9),
      forecastItem("2026-12-10T21:00:00Z", 27, 0.6, 2.5),
    ],
  });
  const days = aggregateWeatherDays(slots);
  expect(weatherDate(slots[0].at)).toBe("2026-12-10");
  expect(days.map((day) => day.date)).toEqual(["2026-12-10", "2026-12-11"]);
  expect(days[1]).toMatchObject({
    high: 27,
    low: 25,
    rainChance: 60,
    rain: 3.75,
    slotCount: 2,
    partial: true,
    wind: 18,
  });
  const full = parseForecastSlots({
    list: Array.from({ length: 8 }, (_, index) =>
      forecastItem(
        new Date(Date.parse("2026-12-10T18:00:00Z") + index * 3 * 3600_000).toISOString(),
      ),
    ),
  });
  expect(aggregateWeatherDays(full)[0].partial).toBe(false);
});

test("requests send exact selected coordinates and current conditions come from /weather", async () => {
  process.env.VITE_OPENWEATHER_API_KEY = "unit-test-key";
  const urls: URL[] = [];
  globalThis.fetch = mock(async (input: string | URL | Request) => {
    const url = new URL(String(input));
    urls.push(url);
    return Response.json(
      url.pathname.endsWith("/weather")
        ? current(18.4)
        : {
            list: [forecastItem("2026-12-10T09:00:00Z", 29)],
          },
    );
  }) as typeof fetch;
  const report = await fetchDetailedWeather(point);
  expect(urls.map((url) => url.pathname.split("/").at(-1)).sort()).toEqual(["forecast", "weather"]);
  for (const url of urls) {
    expect(url.searchParams.get("lat")).toBe("24.1234567");
    expect(url.searchParams.get("lon")).toBe("90.7654321");
    expect(url.searchParams.get("units")).toBe("metric");
  }
  expect(report.current?.temp).toBe(18.4);
  expect(report.slots[0].temp).toBe(29);
  expect(report.location).toEqual(point);
  expect(report.forecastFrom).toBe(report.slots[0].at);
});

test("one failed provider product never becomes fake current or forecast weather", async () => {
  process.env.VITE_OPENWEATHER_API_KEY = "unit-test-key";
  globalThis.fetch = mock(async (input: string | URL | Request) =>
    String(input).includes("/weather?")
      ? new Response("url-with-key-must-not-be-repeated", { status: 401 })
      : Response.json({ list: [forecastItem("2026-12-10T09:00:00Z")] }),
  ) as typeof fetch;
  const report = await fetchDetailedWeather(point);
  expect(report.current).toBeNull();
  expect(report.currentError).toBe("Weather service returned HTTP 401.");
  expect(report.slots).toHaveLength(1);
  expect(report.currentError).not.toContain("unit-test-key");

  globalThis.fetch = mock(async (input: string | URL | Request) =>
    Response.json(String(input).includes("/weather?") ? current() : { list: [] }),
  ) as typeof fetch;
  const currentOnly = await fetchDetailedWeather(point);
  expect(currentOnly.current?.temp).toBe(21);
  expect(currentOnly.forecast).toEqual([]);
  expect(currentOnly.forecastFrom).toBeNull();
  expect(currentOnly.forecastError).toContain("empty");
});

test("malformed weather is rejected and cancellation is retained", async () => {
  expect(() => parseCurrentWeather({ ...current(), main: { temp: "21" } })).toThrow("incomplete");
  expect(() => parseForecastSlots({ list: [forecastItem("2026-12-10T09:00:00Z", 25, 2)] })).toThrow(
    "incomplete",
  );
  process.env.VITE_OPENWEATHER_API_KEY = "unit-test-key";
  globalThis.fetch = mock(async () =>
    Response.json({ error: "private provider details" }),
  ) as typeof fetch;
  await expect(fetchDetailedWeather(point)).rejects.toThrow("Weather is unavailable");
  const controller = new AbortController();
  controller.abort();
  await expect(fetchDetailedWeather(point, controller.signal)).rejects.toMatchObject({
    name: "AbortError",
  });
});

test("district cache and advisor context retain the original observation and retrieval times", async () => {
  process.env.VITE_OPENWEATHER_API_KEY = "unit-test-key";
  const observation = current(23.5);
  const fetcher = mock(async (input: string | URL | Request) => {
    const url = String(input);
    return Response.json(
      url.includes("/weather?")
        ? observation
        : url.includes("/forecast?")
          ? { list: [forecastItem("2026-12-10T09:00:00Z")] }
          : { data: [], meta: { source: "dataset", is_fallback: true } },
    );
  });
  globalThis.fetch = fetcher as typeof fetch;
  const first = await fetchWeatherByDistrict("Jashore");
  expect(first.observedAt).toBe(observation.dt * 1000);
  expect(first.fetchedAt).toBeNumber();
  expect(await fetchWeatherByDistrict("Jessore")).toBe(first);
  expect(fetcher).toHaveBeenCalledTimes(2);

  const context = await buildContext("Jashore", "en");
  expect(context.weather).toMatchObject({
    temp: 23.5,
    source: "OpenWeather current observation",
    observed_at: new Date(first.observedAt!).toISOString(),
    fetched_at: new Date(first.fetchedAt!).toISOString(),
  });
  const text = formatChatContext(context, "en");
  expect(text).toContain("current weather observation");
  expect(text).toContain(new Date(first.observedAt!).toISOString());
  expect(text).not.toContain("forecast snapshot");
  expect(text).toContain("Retrieval time does not establish observation freshness");
});
