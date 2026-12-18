/**
 * The one document preview (Part II 9): any "View" in SADEED opens the paper
 * in <DocumentPreview /> over the page it was pressed on - never a download,
 * never a new tab. Kept outside React, as notify() is, so a list, a card or
 * an API helper can open it without passing anything down.
 */

const listeners = new Set();

export function subscribePreview(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Opens the preview on a paper: { downloadPath | fileUrl, fileName, type? }. */
export function previewDocument(paper) {
  if (!paper || !(paper.downloadPath || paper.fileUrl)) return;
  listeners.forEach((listener) => listener(paper));
}
