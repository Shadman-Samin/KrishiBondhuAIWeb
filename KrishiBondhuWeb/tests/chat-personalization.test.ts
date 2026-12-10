import { expect, test } from "bun:test";
import {
  chatDistrict,
  chatEvidenceNeeds,
  formatChatContext,
  selectRelevantContext,
} from "../src/lib/chat-context";
import { buildContext } from "../src/lib/model-api";
import { resolveDistrict } from "../src/lib/weather-api";

const context = {
  farmer: { district: "Rajshahi", language: "English" },
  farm: {
    district: "Rajshahi",
    upazila: "Paba",
    crops: [
      { id: "tomato", name: "Tomato", nameBn: "টমেটো", stage: "fruiting" },
      { id: "rice", name: "Rice", nameBn: "ধান", stage: "vegetative" },
    ],
    landArea: "3",
    landUnit: "acre",
    irrigation: "drip",
  },
  soil: { chosen_crop: "tomato", ph: 6.2 },
  weather: { temp: 29, condition: "clear" },
  market_meta: { source: "DAM" },
  market: [
    { crop: "Tomato", price: 50 },
    { crop: "Rice", price: 35 },
  ],
};

const user = (...content: string[]) =>
  content.map((text) => ({ role: "user" as const, content: text }));

test("social and nonagricultural requests do not receive a farm-profile recap", () => {
  for (const question of [
    "Hello!",
    "Thanks",
    "What is crop rotation?",
    "Tell me a joke.",
    "আমাকে একটি মজার গল্প বলুন।",
  ]) {
    expect(selectRelevantContext(context, user(question))).toEqual({});
    expect(chatEvidenceNeeds(user(question))).toEqual({ weather: false, market: false });
  }
});

test("a crop named in the latest follow-up replaces the previous crop", () => {
  const selected = selectRelevantContext(
    context,
    user("My tomatoes need more water.", "What about rice irrigation?"),
  );
  expect(selected.farm).toMatchObject({ crops: [{ name: "Rice", stage: "vegetative" }] });
  expect(JSON.stringify(selected.farm)).not.toContain("Tomato");
  expect(selected.soil).toBeUndefined();
});

test("an explicit district excludes weather and farm data for the saved location", () => {
  const selected = selectRelevantContext(context, user("What is the weather in Dhaka today?"));
  expect(selected.farmer).toMatchObject({ district: "Dhaka" });
  expect(selected.weather).toBeUndefined();
  expect(selected.farm).toBeUndefined();
  expect(chatDistrict(user("Will it rain in Chattogram?"), "Rajshahi")).toBe("Chittagong");
  expect(chatDistrict(user("ঢাকায় আজ বৃষ্টি হবে?"), "Rajshahi")).toBe("Dhaka");
  expect(chatDistrict(user("Is it rainy here?"), "Rajshahi")).toBe("Rajshahi");
});

test("weather requests use and label the district in the user's question", async () => {
  const nativeFetch = globalThis.fetch;
  const nativeKey = process.env.VITE_OPENWEATHER_API_KEY;
  const locations: URL[] = [];
  process.env.VITE_OPENWEATHER_API_KEY = "personalization-test-key";
  globalThis.fetch = (async (input) => {
    const url = new URL(String(input));
    locations.push(url);
    if (url.pathname.endsWith("/forecast")) return Response.json({ list: [] });
    return Response.json({
      dt: 1796882400,
      main: { temp: 22, feels_like: 22, humidity: 70 },
      weather: [{ main: "Clear" }],
      wind: { speed: 2 },
    });
  }) as typeof fetch;
  try {
    const messages = user("What is the weather in Dhaka today?");
    const built = await buildContext("Rajshahi", "en", null, undefined, messages);
    const district = resolveDistrict("Dhaka")!;
    expect(locations).toHaveLength(2);
    expect(
      locations.every(
        (url) =>
          url.searchParams.get("lat") === String(district.lat) &&
          url.searchParams.get("lon") === String(district.lon),
      ),
    ).toBe(true);
    expect(built.weather).toMatchObject({ district: "Dhaka", temp: 22 });
    const selected = selectRelevantContext(built, messages);
    expect(formatChatContext(selected, "en")).toContain("current weather observation for Dhaka");
  } finally {
    globalThis.fetch = nativeFetch;
    if (nativeKey === undefined) delete process.env.VITE_OPENWEATHER_API_KEY;
    else process.env.VITE_OPENWEATHER_API_KEY = nativeKey;
  }
});

test("a crop-specific question selects its matching crop without unrelated live data", () => {
  const selected = selectRelevantContext(
    context,
    user("My tomato leaves have yellow spots. What should I check?"),
  );
  expect(selected.farm).toMatchObject({ crops: [{ name: "Tomato", stage: "fruiting" }] });
  expect(selected.soil).toBeUndefined();
  expect(selected.weather).toBeUndefined();
  expect(selected.market).toBeUndefined();
  expect(JSON.stringify(selected)).not.toContain("landArea");
});

test("direct crop wording wins over the saved crop for current prices", () => {
  const messages = user("Show the current price for rice at my farm");
  const selected = selectRelevantContext(context, messages);
  expect(selected.market).toEqual([{ crop: "Rice", price: 35 }]);
  expect(selected.farm).toMatchObject({ crops: [{ name: "Rice", stage: "vegetative" }] });
  expect(chatEvidenceNeeds(messages)).toMatchObject({ market: true });
  const unrelated = selectRelevantContext(context, user("How do I prevent tomato blight?"));
  expect(unrelated.market).toBeUndefined();
});

test("local weather uses the saved district only when weather is asked for", () => {
  const messages = user("Will it rain here today?");
  const selected = selectRelevantContext(context, messages);
  expect(selected.weather).toBe(context.weather);
  expect(selected.farmer).toBe(context.farmer);
  expect(selected.market).toBeUndefined();
  expect(chatEvidenceNeeds(messages)).toMatchObject({ weather: true, market: false });
});

test("a short follow-up can refer back to the user's crop; explicit crop overrides soil crop", () => {
  const followUp = user("My tomato soil is dry", "How much water should I use for it?");
  expect(selectRelevantContext(context, followUp).farm).toMatchObject({
    crops: [{ name: "Tomato" }],
  });
  expect(chatEvidenceNeeds(followUp)).toMatchObject({ weather: true });
  const overridden = selectRelevantContext(
    context,
    user("I am growing rice, not tomato. What fertilizer should I use?"),
  );
  expect(overridden.farm).toMatchObject({ crops: [{ name: "Rice" }] });
  expect(overridden.soil).toBeUndefined();
});

test("the Space context formatter accepts a selected, minimal context", () => {
  const selected = selectRelevantContext(context, user("What is tomato's current market price?"));
  const formatted = formatChatContext(selected, "en");
  expect(formatted).toContain("market observations");
  expect(formatted).not.toContain("soil");
  expect(formatted).toContain("Tomato");
});
