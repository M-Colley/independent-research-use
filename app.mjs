// SPDX-License-Identifier: MIT
import {
  dateISO,
  isFresh,
  link,
  matches,
  normalize,
  summary,
  windowDates,
} from "./core.mjs";
import { search, load, nextPage } from "./openalex.mjs";
import { offline } from "./sample.mjs";
import { reviewLock, updateReview } from "./reviews.mjs";

const $ = (id) => document.getElementById(id);
const local = chrome.storage.local;
const nf = (n) => n.toLocaleString();
const make = (tag, text, cls = "") => {
  const item = document.createElement(tag);
  item.textContent = text;
  item.className = cls;
  return item;
};
function button(text, run, cls = "link") {
  const b = make("button", text, cls);
  b.type = "button";
  b.onclick = run;
  return b;
}
function external(label, url) {
  const a = make("a", label);
  if (link(url)) {
    a.href = link(url);
    a.target = "_blank";
    a.rel = "noopener noreferrer";
  }
  return a;
}
let scan,
  reviews = {},
  launch = { name: "", titles: [] },
  mode = "all",
  editing,
  busy = false;
const demo = () => scan?.profile.id === "example";
const verdictKey = (id) => "decision:" + id + ":";
const cacheKey = (id) => "scan:" + id;

function tell(message = "") {
  $("message").hidden = !message;
  $("message").textContent = message;
}
async function task(label, operation) {
  if (busy) return;
  busy = true;
  document.body.inert = true;
  tell(label);
  try {
    await operation();
    tell();
  } catch (err) {
    console.warn(err.name);
    tell(
      err.name === "TimeoutError"
        ? "OpenAlex took too long to respond. Try again later."
        : err.message || "Unable to load records. Try again.",
    );
  } finally {
    busy = false;
    document.body.inert = false;
  }
}
async function getReviews(id) {
  const prefix = verdictKey(id);
  const keys = (await local.getKeys()).filter((k) => k.startsWith(prefix));
  return Object.fromEntries(
    Object.entries(await local.get(keys)).map(([k, r]) => [
      k.slice(prefix.length),
      r,
    ]),
  );
}
async function syncReviews() {
  const current = scan;
  if (!current || demo()) return;
  const fresh = await getReviews(current.profile.id);
  if (current !== scan) return;
  reviews = fresh;
  render();
}
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || demo()) return;
  const keys = Object.keys(changes);
  if (!scan) {
    if (keys.some((key) => /^(profile|decision):/.test(key)))
      recent().catch((e) => tell(e.message));
    return;
  }
  const id = scan.profile.id;
  const profileChange = changes["profile:" + id];
  if (profileChange && !profileChange.newValue) {
    $("edit").close();
    reset();
    return;
  }
  if (keys.some((key) => key.startsWith(verdictKey(id))))
    syncReviews().catch((e) => tell(e.message));
});
async function remember(s) {
  const scans = (await local.getKeys()).filter((k) => k.startsWith("scan:"));
  const previous = Object.entries(await local.get(scans))
    .filter(([k]) => k !== cacheKey(s.profile.id))
    .sort((a, b) => b[1].fetched - a[1].fetched);
  await local.remove(previous.slice(4).map(([k]) => k));
  await local.set({
    [cacheKey(s.profile.id)]: s,
    ["profile:" + s.profile.id]: s.profile,
  });
}
function choice(parent, profile, subtitle) {
  const option = button(profile.name, () => openAuthor(profile), "choice");
  option.append(
    make("span", profile.org, "meta"),
    make("span", subtitle, "meta"),
  );
  parent.append(option);
}
async function localScores() {
  const keys = (await local.getKeys()).filter(
    (k) => k.startsWith("profile:") || k.startsWith("decision:"),
  );
  const data = await local.get(keys);
  const byAuthor = new Map();
  for (const key of keys) {
    if (!key.startsWith("decision:")) continue;
    const id = key.split(":")[1];
    if (!byAuthor.has(id)) byAuthor.set(id, []);
    byAuthor.get(id).push(data[key]);
  }
  return keys
    .filter((k) => k.startsWith("profile:"))
    .map((k) => {
      const profile = data[k];
      const { score, reviewed } = summary([], byAuthor.get(profile.id) || []);
      return { profile, score, reviewed };
    })
    .sort((a, b) => a.profile.name.localeCompare(b.profile.name));
}
async function recent() {
  const slot = $("recent");
  slot.replaceChildren();
  const list = await localScores();
  if (!list.length) return;
  const heading = make("div", "", "between");
  const exportAll = button("Export local scores ↓", () =>
    task("Preparing local scores…", async () => {
      downloadJSON("local-scores", {
        version: 1,
        window: windowDates(),
        basis: "Partial local review of citing papers",
        researchers: await localScores(),
      });
    }),
  );
  heading.append(make("h2", "Saved researchers"), exportAll);
  slot.append(
    heading,
    make(
      "p",
      "Partial reviews only. Opening a profile refreshes its citations if the cache is missing or over 24 hours old.",
      "hint",
    ),
  );
  for (const { profile, score, reviewed } of list)
    choice(
      slot,
      profile,
      profile.id +
        " · " +
        (score === null
          ? "Unassessed"
          : "Teams verified " + score + " · Papers reviewed " + reviewed),
    );
}
function reset() {
  tell();
  scan = null;
  reviews = {};
  $("lookup").hidden = false;
  $("back").hidden = $("results").hidden = true;
  $("feed").replaceChildren();
  $("filter").value = "";
  recent().catch((e) => tell(e.message));
  window.scrollTo(0, 0);
}
$("back").onclick = $("home").onclick = reset;
$("info").onclick = () => $("method").showModal();
$("query").oninput = () => $("choices").replaceChildren();
$("forget").onclick = async () => {
  if (
    !confirm(
      "Delete all saved researchers, downloaded records and local decisions? Export any evidence you want to keep first.",
    )
  )
    return;
  await navigator.locks.request(reviewLock, () => local.clear());
  await chrome.storage.session.clear();
  location.replace(chrome.runtime.getURL("index.html"));
};

$("searchBox").onsubmit = (e) => {
  e.preventDefault();
  const q = $("query").value.trim();
  if (!q) return;
  task("Looking for matching researchers in OpenAlex…", async () => {
    const slot = $("choices");
    slot.replaceChildren();
    const hits = await search(q);
    slot.append(
      make("h2", hits.length ? "Choose a researcher" : "No researchers found"),
    );
    slot.append(
      make(
        "p",
        hits.length
          ? "Compare affiliations and identifiers before selecting."
          : "Try a different spelling or an OpenAlex author ID.",
        "hint",
      ),
    );
    for (const p of hits)
      choice(
        slot,
        p,
        nf(p.count) + " works · " + p.id + (p.orcid ? " · " + p.orcid : ""),
      );
  });
};
function show(s, r, initial = true) {
  scan = s;
  reviews = r;
  $("lookup").hidden = true;
  $("results").hidden = $("back").hidden = false;
  if (initial) {
    mode = "all";
    $("filter").value = "";
    window.scrollTo(0, 0);
  }
  $("name").textContent = s.profile.name;
  $("subtitle").textContent = demo()
    ? "OFFLINE EXAMPLE / FICTIONAL DATA"
    : "OPENALEX / " + s.profile.id;
  $("org").textContent = s.profile.org;
  if (!demo())
    $("org").append(
      " · ",
      external("Author record ↗", "https://openalex.org/" + s.profile.id),
    );
  $("refresh").hidden = demo();
  const compare = launch.titles.length && !demo();
  $("match").hidden = !compare;
  if (compare) {
    const n = matches(s.sources, launch.titles);
    $("match").textContent =
      "Scholar profile for " +
      launch.name +
      " · Titles loaded " +
      launch.titles.length +
      " · Exact title matches " +
      n +
      ". " +
      (n
        ? "Check the matched identity before reviewing."
        : "Verify the author carefully. A name match alone is unreliable.");
  }
  render();
}
function openAuthor(profile, force = false) {
  task(
    "Checking OpenAlex for original works and recent citations…",
    async () => {
      const key = cacheKey(profile.id);
      const cached = (await local.get(key))[key];
      let s = cached;
      if (force || !isFresh(cached)) {
        try {
          s = await load(profile);
          await remember(s);
        } catch (e) {
          if (cached) {
            show(cached, await getReviews(profile.id));
            throw Error(
              "Refresh failed. Showing previously saved records. " + e.message,
            );
          }
          throw e;
        }
      }
      show(s, await getReviews(profile.id));
    },
  );
}
$("refresh").onclick = () => openAuthor(scan.profile, true);
$("example").onclick = () => {
  tell();
  const example = offline();
  show(example.scan, example.reviews);
};
$("more").onclick = () =>
  task("Loading the next page of citing papers…", async () => {
    const updated = await nextPage(scan);
    await remember(updated);
    show(updated, reviews, false);
  });
$("switch").onclick = (e) => {
  if (!e.target.dataset.filter) return;
  mode = e.target.dataset.filter;
  render();
};
$("filter").oninput = () => render();

function render() {
  const { score, reviewed, uniqueLeads, live, active } = summary(
    scan.rows,
    reviews,
  );
  $("score").textContent = score === null ? "…" : nf(score);
  $("scoreText").textContent = reviewed
    ? "Verified locally · " + nf(reviewed) + " papers reviewed"
    : "Awaiting evidence review";
  $("papers").textContent = nf(active.length);
  $("paperText").textContent =
    "Of " + nf(scan.total) + " candidates reported by OpenAlex";
  if (demo()) $("paperText").textContent = "Illustrative candidate papers";
  $("leads").textContent = nf(uniqueLeads);
  $("coverage").textContent =
    "Using " +
    nf(scan.sources.length) +
    " of " +
    nf(scan.sourceTotal) +
    " source works by citation count · Citing papers from " +
    scan.from +
    " to " +
    scan.until +
    " · Retrieved " +
    new Date(scan.fetched).toLocaleString() +
    ". The team count includes all current saved reviews. First authors describe loaded records only.";
  $("more").hidden =
    demo() || scan.end || scan.page * 100 >= scan.total || scan.page >= 10;
  $("limit").textContent = demo()
    ? "Example edits reset when reopened."
    : scan.page >= 10 && scan.total > 1000
      ? "Pilot limit of 1,000 citing papers reached."
      : "Newest papers first. Refresh returns to the first page and keeps your decisions.";
  const reviewedRows = live.map((r) => r.row);
  const collection =
    mode === "reviewed" || mode === "use" ? reviewedRows : active;
  const query = normalize($("filter").value);
  for (const b of $("switch").querySelectorAll("button"))
    b.setAttribute("aria-pressed", mode === b.dataset.filter);
  const list = $("feed");
  list.replaceChildren();
  const fragment = document.createDocumentFragment();
  for (const row of collection) {
    const review = reviews[row.id];
    if (
      (mode === "pending" && review) ||
      (mode === "use" && review?.kind !== "use")
    )
      continue;
    if (
      query &&
      !normalize(
        [
          row.title,
          row.first,
          ...row.targets.map((t) => t.title),
          review?.team,
        ].join(" "),
      ).includes(query)
    )
      continue;
    fragment.append(card(row, review));
  }
  if (!fragment.childNodes.length)
    fragment.append(make("p", "No papers in this view.", "empty"));
  list.append(fragment);
}
function card(row, r) {
  const art = make("article", "");
  const meta = make("div", row.date + " · " + row.first, "meta");
  if (row.status !== "clear")
    meta.append(
      make(
        "span",
        row.status === "shared"
          ? "Shared author"
          : "Incomplete authorship or references",
        "pill warn",
      ),
    );
  if (r)
    meta.append(
      make(
        "span",
        r.kind === "use" ? "Verified use" : "No use confirmed",
        "pill",
      ),
    );
  art.append(meta, make("h3", row.title));
  for (const target of row.targets) {
    const cited = make("p", "Cites  ", "citation");
    cited.append(
      demo()
        ? target.title
        : external(target.title, "https://openalex.org/" + target.id),
    );
    art.append(cited);
  }
  if (r?.kind === "use") {
    const proof = make("p", r.team + " · " + r.note, "proof");
    if (!demo()) proof.append(" ", external("Evidence ↗", r.url));
    art.append(proof);
  }
  const actions = make("div", "", "actions");
  if (!demo()) {
    actions.append(external("Citing paper ↗", row.url));
    if (row.access && row.access !== row.url)
      actions.append(external("Open text ↗", row.access));
  }
  if (row.targets.length)
    actions.append(
      button(
        r?.kind === "use" ? "Edit evidence" : "Verify use",
        () => edit(row, r),
        "outline small",
      ),
    );
  if (!r)
    actions.append(
      button(
        "No use confirmed",
        () => save(row, r, { kind: "skip", row }),
        "link faint",
      ),
    );
  if (r)
    actions.append(
      button("Undo decision", () => save(row, r, null), "link faint"),
    );
  art.append(actions);
  return art;
}

async function save(row, expected, value) {
  try {
    if (demo()) {
      if (value) reviews[row.id] = value;
      else delete reviews[row.id];
      render();
    } else {
      const key = verdictKey(scan.profile.id) + row.id;
      const saved = await updateReview(local, key, expected, value);
      await syncReviews();
      if (!saved) {
        const message =
          "Another tab changed this decision. Your change was not saved.";
        if ($("edit").open)
          alert(
            message +
              " Copy any draft notes before closing and reopening the form.",
          );
        else tell(message);
        return;
      }
    }
    $("edit").close();
    tell();
  } catch (e) {
    if ($("edit").open) alert(e.message);
    else tell(e.message);
  }
}
function edit(row, r) {
  editing = { row, expected: r };
  $("review").reset();
  $("reviewTitle").textContent = row.title;
  $("context").textContent =
    row.status === "shared"
      ? "This paper shares an author. Check independent leadership carefully."
      : "Confirm use in the cited source and the downstream work.";
  $("source").replaceChildren(
    ...row.targets.map((t) => new Option(t.title, t.id)),
  );
  if (r?.source) $("source").value = r.source;
  $("team").value = r?.team || "";
  $("teams").replaceChildren(
    ...[
      ...new Set(
        Object.values(reviews)
          .map((item) => item.team)
          .filter(Boolean),
      ),
    ].map((t) => new Option(t, t)),
  );
  $("proof").value = r?.url || row.url;
  $("note").value = r?.note || "";
  $("edit").showModal();
}
$("cancel").onclick = () => $("edit").close();
$("review").onsubmit = (e) => {
  e.preventDefault();
  const team = $("team").value.trim(),
    url = link($("proof").value),
    note = $("note").value.trim(),
    source = $("source").value;
  if (!team || !url || !note || !source) {
    alert(
      "Choose an output, enter a team, provide an HTTPS evidence URL and describe the use.",
    );
    return;
  }
  save(editing.row, editing.expected, {
    row: editing.row,
    kind: "use",
    team,
    source,
    url,
    note,
  });
};
$("download").onclick = () => {
  task("Preparing evidence…", async () => {
    const current = scan;
    const fictional = demo();
    const records = fictional ? reviews : await getReviews(current.profile.id);
    const { score, reviewed } = summary(current.rows, records);
    downloadJSON(current.profile.id, {
      version: 1,
      asOf: dateISO(),
      fictional,
      score,
      reviewed,
      scan: current,
      reviews: records,
    });
  });
};
function downloadJSON(name, data) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "IRU-" + name + "-" + dateISO() + ".json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
async function start() {
  const id = new URL(location.href).searchParams.get("launch");
  if (id) {
    const key = "launch:" + id;
    launch = (await chrome.storage.session.get(key))[key] || launch;
    await chrome.storage.session.remove(key);
    history.replaceState(null, "", "index.html");
  }
  $("query").value = launch.name;
  if (launch.name)
    $("origin").textContent =
      "From this Scholar profile · " +
      launch.titles.length +
      " titles available for local matching.";
  reset();
}
start().catch((e) => tell(e.message));
