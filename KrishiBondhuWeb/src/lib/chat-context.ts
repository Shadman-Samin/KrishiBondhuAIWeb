import type { ChatLang, ChatMessage } from "@/lib/model-api";
import { DISTRICTS, resolveDistrict } from "@/lib/weather-api";

export function formatChatContext(
  context: Record<string, unknown> | undefined,
  lang: ChatLang,
): string {
  if (!context) return "";
  const parts: string[] = [];
  const farmer = context.farmer as { district?: string } | undefined;
  const weather = context.weather as
    | {
        temp?: number;
        humidity?: number;
        condition?: string;
        district?: string;
        observed_at?: string | null;
        fetched_at?: string | null;
      }
    | null
    | undefined;
  if (farmer?.district) parts.push(`district: ${farmer.district}`);
  if (weather && typeof weather.temp === "number")
    parts.push(
      `current weather observation for ${weather.district || farmer?.district || "unknown location"}: ${weather.temp}°C, humidity ${weather.humidity}%, ${weather.condition}; observed at: ${weather.observed_at || "unknown"}; retrieved at: ${weather.fetched_at || "unknown"}. Retrieval time does not establish observation freshness.`,
    );
  const market = context.market as Record<string, unknown>[] | null;
  if (Array.isArray(market) && market.length)
    parts.push(
      `market observations (respect unknown units/dates and freshness): ${market
        .slice(0, 5)
        .map((p) => JSON.stringify(p))
        .join("; ")}`,
    );
  if (context.soil) parts.push(`local soil context: ${JSON.stringify(context.soil)}`);
  if (context.farm) parts.push(`saved farm profile: ${JSON.stringify(context.farm)}`);
  if (context.market_meta) parts.push(`market provenance: ${JSON.stringify(context.market_meta)}`);
  if (!parts.length) return "";
  return lang === "bn"
    ? `[এলাকার তথ্য: ${parts.join(" | ")}]`
    : `[Local context: ${parts.join(" | ")}]`;
}

const SMALL_TALK =
  /^(?:(?:hi|hello|hey|salam|assalamu alaikum|walaikum salam|namaste|namaskar|nomoshkar|thanks|thank you|thank you very much|okay|ok|bye|good morning|good evening|how are you|হ্যালো|সালাম|আসসালামু আলাইকুম|ধন্যবাদ|ঠিক আছে|কেমন আছেন)[!.?,।\s]*)+$/iu;
const MARKET =
  /\b(market\w*|pric\w*|sell\w*|sold|buy\w*|profit\w*|rate)\b|বাজার|দাম|দর|বিক্রি|বেচ|কিন|লাভ/iu;
const WEATHER =
  /\b(weather|rain\w*|temperature|humidity|forecast|irrigat\w*|water\w*|বৃষ্টি|আবহাওয়া|তাপমাত্রা|আর্দ্রতা|সেচ|পানি)\b|বৃষ্টি|আবহাওয়া|তাপমাত্রা|আর্দ্রতা|সেচ|পানি/iu;
const SOIL =
  /\b(soil|fertili[sz]\w*|ph|nitrogen|phosphorus|potassium|compost\w*)\b|মাটি|সার|নাইট্রোজেন|ফসফরাস|পটাশ/iu;
const PERSONAL = /\b(my|our|mine|here|me|i|we)\b|আমার|আমাদের|এখানে|আমি|আমরা/iu;
const EXPLICIT_CROP =
  /\b(rice|paddy|aman|boro|aus|tomato(?:es)?|potato(?:es)?|wheat|maize|corn|jute|onion|pepper|chili|chilli|brinjal|eggplant|tea|banana|mango|lentil|mustard|cucumber|pumpkin|cabbage|cauliflower|okra|beans?)\b|(?<![\p{L}\p{M}\p{N}])(?:ধান|আমন|বোরো|আউশ|টমেটো|আলু|গম|ভুট্টা|পাট|পেঁয়াজ|মরিচ|বেগুন|চা|কলা|আম|ডাল|সরিষা|শসা|কুমড়া|বাঁধাকপি|ফুলকপি|ঢেঁড়স|শিম)(?:ের|র|তে|য়|য়)?(?![\p{L}\p{M}\p{N}])/iu;
const AGRICULTURE =
  /\b(farm\w*|crop\w*|plant\w*|grow\w*|sow\w*|harvest\w*|yield\w*|leaf|leaves|root\w*|seed\w*|pest\w*|disease\w*|blight|spray\w*|cultivat\w*|land|acre|bigha|storage)\b|খামার|কৃষি|ফসল|গাছ|পাতা|বীজ|পোকা|রোগ|জমি|চাষ|সেচ|সার|সংরক্ষণ/iu;
const FOLLOW_UP =
  /^(?:and\b|what about\b|how (?:much|often|long)\b|when\b|can i\b|is (?:it|that)\b)|\b(?:it|them|those)\b|তাহলে|কত|কখন|এটা|এগুলো/iu;

function questionContext(messages: ChatMessage[]) {
  const turns = messages.filter((message) => message.role === "user" && !message.incomplete);
  const latest = turns.at(-1)?.content.trim() ?? "";
  const followUp = FOLLOW_UP.test(latest);
  const question = followUp
    ? turns
        .slice(-2)
        .map((message) => message.content)
        .join(" ")
    : latest;
  return { latest, followUp, question };
}

export function chatDistrict(messages: ChatMessage[], fallback = ""): string {
  const { question } = questionContext(messages);
  let districtName = fallback;
  let lastMention = -1;
  for (const district of DISTRICTS) {
    for (const name of [district.name, district.nameBn, ...district.aliases]) {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const pattern = new RegExp(
        `(?<![\\p{L}\\p{M}\\p{N}])${escaped}(?:য়|য়|তে|র)?(?![\\p{L}\\p{M}\\p{N}])`,
        "giu",
      );
      for (const match of question.matchAll(pattern)) {
        if (match.index! > lastMention) {
          lastMention = match.index!;
          districtName = district.name;
        }
      }
    }
  }
  return districtName;
}

/** Obvious social/definition turns need no farm data; the model decides which remaining details matter. */
export function selectRelevantContext(
  context: Record<string, unknown>,
  messages: ChatMessage[],
): Record<string, unknown> {
  const { latest, followUp, question: q } = questionContext(messages);
  if (!latest || SMALL_TALK.test(latest)) return {};
  if (
    !PERSONAL.test(q) &&
    /^(?:what (?:is|are)\b|define\b|explain\b)|কাকে বলে|কী বলে|কি বলে/iu.test(latest) &&
    !MARKET.test(latest) &&
    !/\b(weather|forecast)\b|আবহাওয়া/iu.test(latest)
  )
    return {};
  if (
    /\b(?:answer generally|in general|ignore my (?:farm|profile)|without (?:my|personal) (?:data|context))\b|সাধারণভাবে|প্রোফাইল ব্যবহার করবেন না/iu.test(
      latest,
    )
  )
    return {};
  const personal = PERSONAL.test(q);
  if (
    !AGRICULTURE.test(q) &&
    !MARKET.test(q) &&
    !WEATHER.test(q) &&
    !SOIL.test(q) &&
    !EXPLICIT_CROP.test(q)
  )
    return {};
  const farmer = context.farmer as Record<string, unknown> | undefined;
  const farm = context.farm as Record<string, unknown> | null | undefined;
  const requestedDistrict = chatDistrict(messages);
  const locationMatches =
    !requestedDistrict ||
    resolveDistrict(String(farm?.district ?? farmer?.district ?? ""))?.name === requestedDistrict;
  const relevantFarmer = requestedDistrict ? { ...farmer, district: requestedDistrict } : farmer;
  const crops = Array.isArray(farm?.crops) ? (farm.crops as Record<string, unknown>[]) : [];
  // A newly named crop replaces the crop discussed in the previous turn.
  const cropQuestion = EXPLICIT_CROP.test(latest) ? latest : q;
  const matchedCrop = crops.find((crop) => {
    const names = [crop.name, crop.nameBn].filter(
      (name): name is string => typeof name === "string" && name.length > 1,
    );
    return names.some((name) => {
      if (!cropQuestion.toLocaleLowerCase().includes(name.toLocaleLowerCase())) return false;
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return (
        !new RegExp(`(?:not|no|without|except)\\s+(?:my\\s+|our\\s+)?${escaped}\\b`, "iu").test(
          cropQuestion,
        ) && !new RegExp(`${escaped}\\s+(?:not|no|নয়|না)`, "iu").test(cropQuestion)
      );
    });
  });
  const selected: Record<string, unknown> = {};
  const currentQuestion = /\b(today|now|current|tonight|tomorrow|আজ|এখন|আগামীকাল)\b/iu.test(latest);
  if (
    (personal || (WEATHER.test(q) && currentQuestion) || (MARKET.test(q) && personal)) &&
    relevantFarmer
  )
    selected.farmer = relevantFarmer;
  if (locationMatches && (personal || followUp || matchedCrop)) {
    if (farm) {
      const cropList = matchedCrop ? [matchedCrop] : EXPLICIT_CROP.test(cropQuestion) ? [] : crops;
      const relevantFarm: Record<string, unknown> = {
        ...(typeof farm.district === "string" && farm.district ? { district: farm.district } : {}),
        ...(typeof farm.upazila === "string" && farm.upazila ? { upazila: farm.upazila } : {}),
        ...(cropList.length
          ? {
              crops: cropList.map(({ name, nameBn, stage, plantingDate }) => ({
                name,
                nameBn,
                stage,
                plantingDate,
              })),
            }
          : {}),
      };
      if (
        /\b(?:land|area|acre|bigha|yield|irrigat|water|store|storage|warehouse)\b|জমি|একর|বিঘা|ফলন|সেচ|সংরক্ষণ/iu.test(
          q,
        )
      ) {
        for (const key of ["landArea", "landUnit", "irrigation", "storageAvailable"])
          if (key in farm) relevantFarm[key] = farm[key];
      }
      if (Object.keys(relevantFarm).length) selected.farm = relevantFarm;
    }
  }
  if (MARKET.test(q)) {
    const market = context.market as Record<string, unknown>[] | undefined;
    const requested = market?.filter((row) =>
      [row.crop, row.cropBn].some(
        (name) =>
          typeof name === "string" &&
          cropQuestion.toLocaleLowerCase().includes(name.toLocaleLowerCase()),
      ),
    );
    if (market) selected.market = requested?.length ? requested : market;
    if (context.market_meta) selected.market_meta = context.market_meta;
  }
  if (WEATHER.test(q)) {
    const weather = context.weather as Record<string, unknown> | undefined;
    const weatherDistrict = resolveDistrict(
      String(weather?.district ?? farmer?.district ?? ""),
    )?.name;
    if (weather && (!requestedDistrict || weatherDistrict === requestedDistrict))
      selected.weather = weather;
    if (relevantFarmer) selected.farmer = relevantFarmer;
  }
  const soilContext = context.soil as { chosen_crop?: unknown } | null | undefined;
  const soilCrop = typeof soilContext?.chosen_crop === "string" ? soilContext.chosen_crop : "";
  const soilCropMatches =
    !soilCrop ||
    !EXPLICIT_CROP.test(cropQuestion) ||
    (cropQuestion.toLocaleLowerCase().includes(soilCrop.toLocaleLowerCase()) &&
      !new RegExp(
        `(?:not|no|without|except)\\s+(?:my\\s+|our\\s+)?${soilCrop.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`,
        "iu",
      ).test(cropQuestion)) ||
    (matchedCrop &&
      soilCrop.toLocaleLowerCase() === String(matchedCrop.id ?? "").toLocaleLowerCase());
  if (
    locationMatches &&
    SOIL.test(q) &&
    (personal || followUp || matchedCrop) &&
    soilCropMatches &&
    context.soil
  )
    selected.soil = context.soil;
  return selected;
}

export function chatEvidenceNeeds(messages: ChatMessage[]) {
  const { latest, question: q } = questionContext(messages);
  if (!latest || SMALL_TALK.test(latest)) return { weather: false, market: false };
  return { weather: WEATHER.test(q), market: MARKET.test(q) };
}
