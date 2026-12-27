// SPDX-License-Identifier: MIT
export const DAY = 86400000;
export const dateISO = (date = new Date()) => date.toISOString().slice(0, 10);

export function windowDates(now = new Date()) {
  const end = dateISO(now);
  const start = new Date(end);
  start.setUTCFullYear(start.getUTCFullYear() - 5);
  // A leap day maps to March 1 in an ordinary year.
  if (start.getUTCMonth() === now.getUTCMonth())
    start.setUTCDate(start.getUTCDate() + 1);
  return { from: dateISO(start), until: end };
}

export function link(value) {
  try {
    const u = new URL(value);
    if (u.protocol === "https:" && !u.username && !u.password) return u.href;
  } catch {}
  return "";
}

export function normalize(value) {
  return String(value || "")
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/\s+/gu, " ");
}
export function matches(sources, titles) {
  const key = (t) => normalize(t).replace(/[^\p{L}\p{N}]+/gu, "");
  const names = new Set(titles.map(key).filter(Boolean));
  return new Set(sources.map((s) => key(s.title)).filter((t) => names.has(t)))
    .size;
}

export function summary(rows, reviews, now = new Date()) {
  const { from, until } = windowDates(now);
  const current = (r) => r.date >= from && r.date <= until;
  const live = Object.values(reviews).filter((r) => current(r.row));
  const teams = new Set(
    live
      .filter((r) => r.kind === "use")
      .map((r) => normalize(r.team))
      .filter(Boolean),
  );
  const active = rows.filter(current);
  const authors = new Set(
    active
      .filter((r) => r.status === "clear" && r.firstId)
      .map((r) => r.firstId),
  );
  return {
    score: live.length ? teams.size : null,
    reviewed: live.length,
    uniqueLeads: authors.size,
    live,
    active,
  };
}
export function mergeRows(a, b) {
  return [...new Map([...a, ...b].map((r) => [r.id, r])).values()];
}

export function isFresh(scan, now = Date.now()) {
  return !!scan && now >= scan.fetched && now - scan.fetched < DAY;
}
