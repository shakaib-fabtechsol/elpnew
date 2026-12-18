/**
 * Versions of a paper (Part II 9).
 *
 * Replacing a copy files the new one and points the old one at it
 * (`replacedById`); the old one stays on file as an earlier version. So the
 * current papers are the ones nothing has replaced, and a paper's earlier
 * versions are the chain that leads up to it. Lists show the current ones
 * and offer "Versions (n)" for the rest.
 */

export const isCurrent = (paper) => !paper?.replacedById;

/** The papers nothing has replaced. */
export const currentPapers = (papers = []) => papers.filter(isCurrent);

/** The copies this one replaced, newest first: the one it replaced, then the one before that... */
export function earlierVersions(paper, papers = []) {
  const out = [];
  let id = paper?.id;
  const seen = new Set();
  while (id != null && !seen.has(id)) {
    seen.add(id);
    const before = papers.find((one) => one.replacedById === id);
    if (!before) break;
    out.push(before);
    id = before.id;
  }
  return out;
}

/**
 * After a replace: the old copy marked replaced, the new one added - so a
 * list kept on the page shows the change without reading everything again.
 */
export const withReplacement = (papers = [], old, saved) => [
  ...papers.map((one) => (one.id === old.id ? { ...one, replacedById: saved.id } : one)),
  saved,
];
