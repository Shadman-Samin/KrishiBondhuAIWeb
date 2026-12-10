import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterContextProvider,
} from "@tanstack/react-router";
import { SoilLoading, SoilNotice, SoilReport } from "../src/routes/dashboard/soil";
import { soilText } from "../src/lib/soil-i18n";
import { savedProfile } from "./fixtures/soil";
import type { SoilResult } from "../src/lib/soil-api";

function report(result: SoilResult, lang: "en" | "bn") {
  const rootRoute = createRootRoute();
  const calendar = createRoute({
    getParentRoute: () => rootRoute,
    path: "/dashboard/crop-calendar",
  });
  const router = createRouter({
    routeTree: rootRoute.addChildren([calendar]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  return renderToStaticMarkup(
    <RouterContextProvider router={router}>
      <SoilReport result={result} lang={lang} />
    </RouterContextProvider>,
  );
}

test("loading state announces progress without showing a fabricated score", () => {
  const markup = renderToStaticMarkup(<SoilLoading label={soilText("loading", "bn")} />);
  expect(markup).toContain('role="status"');
  expect(markup).toContain(soilText("loading", "bn"));
  expect(markup).not.toContain('id="soil-health"');
  expect(markup).toContain("motion-safe:animate-pulse");
});

test("location-denied notice explains manual area selection in both languages", () => {
  for (const lang of ["bn", "en"] as const) {
    const markup = renderToStaticMarkup(
      <SoilNotice tone="warning">{soilText("denied", lang)}</SoilNotice>,
    );
    expect(markup).toContain('role="status"');
    expect(markup).toContain(soilText("denied", lang));
  }
});

test("no-data report uses unknown values and explains the coverage gap", () => {
  const result = savedProfile().result;
  result.fallback = "none";
  result.crops = [];
  result.levels = {};
  for (const property of Object.values(result.profile)) property.value = null;
  const markup = report(result, "en");
  expect(markup).toContain(soilText("no_data", "en"));
  expect(markup).toContain(soilText("unknown_verdict", "en"));
  expect(markup).toContain(soilText("unknown", "en"));
  expect(markup).not.toContain("6.5 pH");
});

test("successful report keeps sample warning and working crop-calendar links", () => {
  const markup = report(savedProfile().result, "bn");
  expect(markup).toContain(soilText("sample_data", "bn"));
  expect(markup).toContain("আমন ধান");
  expect(markup).toContain("/dashboard/crop-calendar?crop=");
  expect(markup).toContain("<details");
  expect(markup).toContain(soilText("technical", "bn"));
});

test("sample crop conditions remain labeled even with a non-sample soil profile", () => {
  const result = savedProfile().result;
  result.is_sample = false;
  result.crops[0].is_sample = true;
  for (const lang of ["bn", "en"] as const) {
    expect(report(result, lang)).toContain(soilText("sample_crop", lang));
  }
});

test("a refined report renders the returned test value rather than the estimate", () => {
  const result = savedProfile().result;
  result.profile.ph = {
    value: 7.2,
    unit: "pH",
    confidence: 0.95,
    source: "manual",
    is_sample: false,
  };
  result.confidence = { level: "high", value: 0.95, your_test: true };
  result.score = 75;
  const markup = report(result, "en");
  expect(markup).toContain("7.2 pH");
  expect(markup).toContain("95%");
  expect(markup).toContain("75");
  expect(markup).not.toContain("6 pH");
  // A partial lab refinement must not erase sample disclosure for the remaining fields.
  expect(markup).toContain(soilText("sample_data", "en"));
});
