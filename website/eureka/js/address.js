// The town of 2026 replaced that of 2020. Links to a year that has gone open the one that replaced it.
const replaced = { 2020: 2026 };

/** Reads the end of an address: #1893, #1893/store or #1898/photo/bank. */
export function readAddress(hash) {
  const [year, id, photo] = hash.slice(1).split('/');
  return { year: replaced[year] ?? year, id, photo };
}
