export type LocationLike = { pathname: string; searchStr: string; hash: string };

const LOGIN_PATH = "/login";

export function sanitizeRedirect(raw: unknown): string | null {
  if (typeof raw !== "string" || !raw) return null;

  let value = raw;
  try {
    value = decodeURIComponent(value);
  } catch {
    return null;
  }

  if (!value.startsWith("/") || value.startsWith("//")) return null;
  if (value.includes("\\") || value.includes("://")) return null;
  if ([...value].some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)) {
    return null;
  }
  if (value.split("/").includes("..")) return null;

  const path = value.split(/[?#]/, 1)[0];
  if (path === LOGIN_PATH || path.startsWith(`${LOGIN_PATH}/`)) return null;

  return value;
}

export function buildLoginRedirect(location: LocationLike): string {
  const target = `${location.pathname}${location.searchStr}${location.hash}`;
  const safe = sanitizeRedirect(target) ?? "/dashboard";
  return `${LOGIN_PATH}?redirect=${encodeURIComponent(safe)}`;
}
