// SPDX-License-Identifier: MIT
import { link, mergeRows, windowDates } from "./core.mjs";

const base = "https://api.openalex.org/";
const short = (id) => (id || "").split("/").pop();
const authorFields =
  "id,display_name,works_count,orcid,last_known_institutions";

async function get(path, params) {
  const u = new URL(path, base);
  u.search = new URLSearchParams(params);
  const response = await fetch(u, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(35000),
  });
  if (
    response.status === 429 ||
    response.status === 403 ||
    response.status === 401
  )
    throw Error(
      "OpenAlex has limited keyless access. Try again later or open the offline example.",
    );
  if (!response.ok)
    throw Error(
      "OpenAlex returned HTTP " +
        response.status +
        ". Check the identifier or try again later.",
    );
  return response.json();
}
function author(a) {
  const id = short(a.id);
  if (!/^A\d+$/.test(id))
    throw Error("OpenAlex returned an invalid author identifier.");
  return {
    id,
    name: a.display_name || id,
    org:
      a.last_known_institutions?.[0]?.display_name || "No listed institution",
    count: a.works_count,
    orcid: short(a.orcid),
  };
}
export async function search(text) {
  const q = text
    .trim()
    .replace(/^https:\/\/(www\.)?(openalex\.org|orcid\.org)\//i, "")
    .replace(/\/$/, "");
  if (/^a\d+$/i.test(q))
    return [
      author(await get("authors/" + q.toUpperCase(), { select: authorFields })),
    ];
  const query = /^\d{4}-\d{4}-\d{4}-\d{3}[\dx]$/i.test(q)
    ? { filter: "orcid:" + q.toUpperCase() }
    : { search: q };
  const data = await get("authors", {
    ...query,
    select: authorFields,
    per_page: 8,
  });
  return data.results.map(author);
}
function members(w) {
  return (w.authorships || []).map((a) => short(a.author?.id));
}
function source(w) {
  return {
    id: short(w.id),
    title: w.title || "Untitled work",
    authors: members(w),
    citations: w.cited_by_count,
  };
}
export function candidate(w, sources, authorId) {
  const targets = (w.referenced_works || [])
    .map(short)
    .filter((id) => sources.has(id));
  const ids = new Set([
    authorId,
    ...targets.flatMap((id) => sources.get(id).authors),
  ]);
  const people = members(w);
  const first = w.authorships?.find(
    (a) => a.author_position === "first",
  )?.author;
  const overlap = people.some((p) => p && ids.has(p));
  const incomplete =
    !targets.length ||
    !first?.id ||
    !people.length ||
    people.length >= 100 ||
    people.includes("") ||
    targets.some((id) => {
      const authors = sources.get(id).authors;
      return !authors.length || authors.length >= 100 || authors.includes("");
    });
  return {
    id: short(w.id),
    title: w.title || "Untitled work",
    date: w.publication_date,
    url: link(w.doi) || link(w.id),
    access: link(w.open_access?.oa_url),
    first: first?.display_name || "First author unknown",
    firstId: short(first?.id),
    targets: targets.map((id) => ({ id, title: sources.get(id).title })),
    status: overlap ? "shared" : incomplete ? "unknown" : "clear",
  };
}

export async function nextPage(scan) {
  const sources = new Map(scan.sources.map((s) => [s.id, s]));
  const ids = scan.sources.filter((s) => s.citations > 0).map((s) => s.id);
  if (!ids.length) return scan;
  const result = await get("works", {
    filter:
      "cites:" +
      ids.join("|") +
      ",from_publication_date:" +
      scan.from +
      ",to_publication_date:" +
      scan.until +
      ",is_retracted:false",
    select:
      "id,title,doi,publication_date,authorships,referenced_works,open_access",
    sort: "publication_date:desc",
    page: scan.page + 1,
    per_page: 100,
  });
  const rows = result.results.map((w) =>
    candidate(w, sources, scan.profile.id),
  );
  return {
    ...scan,
    page: scan.page + 1,
    total: result.meta.count,
    rows: mergeRows(scan.rows, rows),
    end: rows.length < 100,
  };
}

export async function load(profile) {
  if (!/^A\d+$/.test(profile.id))
    throw Error("Choose a valid OpenAlex author.");
  const r = await get("works", {
    filter: "authorships.author.id:" + profile.id + ",is_retracted:false",
    select: "id,title,authorships,cited_by_count",
    sort: "cited_by_count:desc",
    per_page: 100,
  });
  return nextPage({
    profile,
    ...windowDates(),
    fetched: Date.now(),
    sources: r.results.map(source),
    sourceTotal: r.meta.count,
    total: 0,
    page: 0,
    rows: [],
  });
}
