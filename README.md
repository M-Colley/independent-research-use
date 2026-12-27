# Independent Research Use for Chrome

Independent Research Use (IRU) is a Chrome extension for documenting how many independent teams have used a researcher's work in the past five years. Open a Google Scholar profile or search OpenAlex directly. Review the citing papers, save evidence and count each team once.

The extension runs locally without a subscription, API key or build step. You verify each use and identify the independent team. A citation alone earns zero points. The extension leaves the score unassessed until you record a decision.

## Install

1. [Download the extension ZIP](https://github.com/M-Colley/independent-research-use/archive/refs/heads/main.zip) and extract it to a permanent folder. You can also clone this repository. Use Chrome 130 or later.
2. Open `chrome://extensions`, enable **Developer mode**, select **Load unpacked** and choose the folder containing `manifest.json`. [Chrome installation guide](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world).
3. Open the extensions menu and select **Independent Research Use**. You can try **Explore an offline example** on any ordinary web page. The fictional example begins with three verified uses by two teams. Its score is 2. Changes to the example last until you leave it.

## Review a profile

1. Visit a public Google Scholar profile and click the extension. It opens a new tab. If the name field is empty, type a name, ORCID or OpenAlex author ID. Manual search works independently of Scholar.
2. Select **Search OpenAlex**. Compare the affiliation, ORCID and author ID before choosing a result. The extension compares the titles already visible on Scholar with the retrieved titles. A match provides a clue. Check the original works for identity errors.
3. Inspect the citing paper and cited work. Select **Verify use** when you can identify the contribution, how the other team used it, and who led that team. Choose the source work, record a stable team label, supply the evidence URL and cite a page, section or file. Check independence even when author lists differ.
4. Use **No use confirmed** for a reviewed paper without convincing evidence. Leave uncertain cases unreviewed. **Undo decision** removes that paper's saved decision. **Reviewed** includes earlier decisions still within the five-year window, even if those papers have left the current results page.
5. Select **Export evidence** for a JSON record of the current sample and all saved decisions for one person. **New search** lists all saved researchers. **Export local scores** downloads their current counts, review totals and identities. Exports support inspection and analysis. The pilot has no import function.

Open tabs share saved decisions. If another tab changes a decision while you edit it, the extension keeps the saved decision and leaves your draft open. Copy the draft before closing the form. Reopen the paper to compare your notes with the latest decision.

## Interpret the numbers

| Display | Meaning |
| --- | --- |
| Independent teams | Number of distinct local team labels with a verified use in the rolling five-year window for this author |
| Awaiting evidence review | No current decisions. Exports represent this with a null score |
| Zero | At least one paper reviewed, with zero verified uses in the reviewed set |
| Citing papers loaded | Unique OpenAlex works retrieved for the sample that still fall inside the window |
| Distinct first authors | Unique first-author IDs on loaded records without detected overlap with the focal author or any matched source author |

The count uses each downstream publication date in UTC. It includes the current date and excludes the date five calendar years earlier. The same team contributes one point across the whole reviewed portfolio. Capitalization and whitespace differences are ignored. Reviewers must reconcile aliases, common project leadership and changes in team membership. Each downstream paper supports one saved team decision for the selected author.

OpenAlex supplies up to 100 of the most cited source works plus up to 100 recent citing papers per page. **Load next 100 citing papers** extends the sample to 1,000 citing papers. Queries exclude records marked retracted at retrieval. The automatic first-author count excludes missing IDs, unresolved source links and potentially truncated author lists. Collaboration patterns, missing references, identity errors and sampling affect the count. One team may have many first authors. Comparing raw scores across people with different coverage or review effort risks misleading conclusions.

## Freshness and privacy

Clicking the extension on a supported Scholar profile reads the displayed name and up to 100 loaded titles for local comparison. It makes no requests to Scholar. [Google Scholar declines bulk record access](https://scholar.google.com/intl/en-us/scholar/help.html). A site layout change or unsupported country domain can prevent automatic name extraction.

Submitting a search sends the query to [OpenAlex](https://help.openalex.org/api/authentication/). Opening a result, refreshing or requesting another page sends public identifiers, date filters and field selections. Keyless access shares an IP-based allowance. A temporary limit can prevent new queries. Following a paper or evidence link opens the linked website. No AI service receives the titles or review notes.

The extension caches up to five result sets in the current Chrome profile. Opening a saved person after 24 hours requests a fresh first page. **Refresh** does this immediately. Other saved profiles remain idle. Reviews stay local across refreshes and persist until undone or cleared. Recheck old decisions after corrections, retractions and author merges. Chrome limits [local extension storage](https://developer.chrome.com/docs/extensions/reference/api/storage) to 10 MB by default. Export your work regularly. **Clear local data** removes saved profiles, caches and decisions for the extension. Downloaded files remain on disk.

## Tests and license

Run `node --test "tests/*.test.mjs"` from this folder with Node.js 24 or later. The offline tests cover the extension package, permissions, simultaneous edits, simulated Scholar markup and browser APIs, date boundaries, duplicates, incomplete metadata, rate limits and data minimization.

Code and synthetic examples use the [MIT license](LICENSE). OpenAlex provides [CC0 metadata](https://help.openalex.org/access/snapshot/). Individual papers retain their own licenses.
