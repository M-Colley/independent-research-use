// SPDX-License-Identifier: MIT
import { windowDates, DAY, dateISO } from "./core.mjs";

export function offline() {
  const titles = [
    "Keyboard navigation in public kiosks",
    "Open task logs for accessible interfaces",
    "A checklist for caption timing",
  ];
  const sources = titles.map((title, i) => ({ title, id: "s" + i }));
  const entries = [
    ["R. Morita", "Comparing caption delays in lecture recordings", 2],
    ["A. Quinn", "Modeling abandoned input sequences", 1],
    ["C. Singh", "Field study of self-service terminals", 0],
    ["J. Hill", "Evaluating navigation under time pressure", 0],
    ["R. Vale", "Computing task errors from open event logs", 1],
    ["D. Kim", "An overview of accessible retail design", 0],
    ["M. Taylor", "Validating an accessibility audit in museums", 0],
  ];
  const rows = entries.map(([first, title, s], i) => ({
    id: "demo" + i,
    title,
    first,
    firstId: "p" + i,
    status: i === 6 ? "shared" : "clear",
    date: dateISO(new Date(Date.now() - (i + 1) * 34 * DAY)),
    url: "https://example.org/study/" + i,
    targets: [sources[s]],
  }));
  const reviews = {};
  for (const [i, team, note] of [
    [
      2,
      "Civic Interaction Lab",
      "The applied protocol used the kiosk tasks in Section 3.",
    ],
    [3, "Civic Interaction Lab", "Appendix A adapts the navigation protocol."],
    [4, "Usability Group", "The analysis script imports the open event logs."],
  ]) {
    const row = rows[i];
    reviews[row.id] = {
      row,
      kind: "use",
      team,
      source: row.targets[0].id,
      note,
      url: row.url,
    };
  }
  reviews.demo5 = { row: rows[5], kind: "skip" };
  return {
    reviews,
    scan: {
      profile: {
        id: "example",
        name: "Jordan Ellis",
        org: "Accessibility and interface design",
      },
      fetched: Date.now(),
      ...windowDates(),
      rows,
      sources,
      total: rows.length,
      sourceTotal: sources.length,
      page: 1,
    },
  };
}
