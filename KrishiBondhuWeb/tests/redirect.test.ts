import { expect, test } from "bun:test";
import { buildLoginRedirect, sanitizeRedirect } from "../src/lib/redirect";

test("sanitizeRedirect keeps internal dashboard paths with search and hash", () => {
  expect(sanitizeRedirect("/dashboard/chat?q=1#top")).toBe("/dashboard/chat?q=1#top");
  expect(sanitizeRedirect("/dashboard?view=all")).toBe("/dashboard?view=all");
});

test("sanitizeRedirect rejects protocol-relative, backslash and external URLs", () => {
  expect(sanitizeRedirect("//evil.example")).toBeNull();
  expect(sanitizeRedirect("/\\\\evil.example")).toBeNull();
  expect(sanitizeRedirect("https://evil.example/dashboard")).toBeNull();
  expect(sanitizeRedirect("javascript:alert(1)")).toBeNull();
  expect(sanitizeRedirect("/dashboard/../../evil")).toBeNull();
});

test("sanitizeRedirect rejects auth loops and empty or malformed values", () => {
  expect(sanitizeRedirect("/login")).toBeNull();
  expect(sanitizeRedirect("/login?redirect=%2Fdashboard")).toBeNull();
  expect(sanitizeRedirect("")).toBeNull();
  expect(sanitizeRedirect(null)).toBeNull();
  expect(sanitizeRedirect(42)).toBeNull();
  expect(sanitizeRedirect("/dashboard%00")).toBeNull();
});

test("buildLoginRedirect encodes the full internal location", () => {
  expect(
    buildLoginRedirect({ pathname: "/dashboard/chat", searchStr: "?q=1", hash: "#top" }),
  ).toBe("/login?redirect=%2Fdashboard%2Fchat%3Fq%3D1%23top");
});
