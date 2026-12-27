// SPDX-License-Identifier: MIT

const scholarDomains = new Set(
  `com ca de fr it es nl be ch at dk se no fi is ie pt gr pl cz hu ro bg sk si hr
   lt lv ee rs ua ru co.uk com.au co.nz co.jp co.kr co.in com.hk com.tw com.sg
   com.my co.id co.th com.vn com.ph com.pk com.bd co.il com.tr com.sa ae co.za
   com.eg com.ng co.ke com.br com.mx com.ar com.co cl com.pe`
    .split(/\s+/)
    .map((suffix) => `scholar.google.${suffix}`),
);

async function readProfile(tab) {
  if (!tab.url || tab.id == null) return;
  const url = new URL(tab.url);
  if (
    url.protocol !== "https:" ||
    !scholarDomains.has(url.hostname) ||
    url.pathname !== "/citations" ||
    !url.searchParams.get("user")?.trim()
  )
    return;

  const [frame] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    args: [url.href],
    func: (expectedUrl) => {
      if (location.href !== expectedUrl) return null;
      const name = document.querySelector("#gsc_prf_in")?.innerText.trim();
      if (!name) return null;
      const titles = [];
      for (const link of document.querySelectorAll(".gsc_a_at")) {
        const title = link.innerText.trim();
        if (title) titles.push(title);
        if (titles.length === 100) break;
      }
      return { name, titles };
    },
  });
  return frame?.result;
}

chrome.action.onClicked.addListener(async (tab) => {
  const page = new URL(chrome.runtime.getURL("index.html"));
  const data = (await readProfile(tab).catch(() => null)) ?? {
    name: "",
    titles: [],
  };
  const id = crypto.randomUUID();
  const key = `launch:${id}`;
  try {
    await chrome.storage.session.set({ [key]: data });
    page.searchParams.set("launch", id);
  } catch {
    // The manual form also works without session storage.
  }
  try {
    await chrome.tabs.create({ url: page.href });
  } catch {
    await chrome.storage.session.remove(key);
  }
});
