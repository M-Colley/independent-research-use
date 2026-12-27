// SPDX-License-Identifier: MIT
export const reviewLock = "iru-review-storage";

// Keep the read, comparison and write together across extension tabs.
export async function updateReview(
  local,
  key,
  expected,
  next,
  locks = navigator.locks,
) {
  return locks.request(reviewLock, async () => {
    const stored = (await local.get(key))[key];
    if (JSON.stringify(stored ?? null) !== JSON.stringify(expected ?? null))
      return false;
    if (next == null) await local.remove(key);
    else await local.set({ [key]: next });
    return true;
  });
}
