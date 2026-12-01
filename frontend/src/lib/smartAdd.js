import { api } from "@/lib/api/client";

/**
 * Smart Add's hand-over: the papers dropped into Smart Add, kept here for the
 * add window they point to (Add Employee, Add New Client), which takes them
 * when it opens and reads every one into its fields. Held in memory only:
 * a reload of the page starts afresh.
 */

let pending = null; // { record, files: [{ file, kind }] }

export const handOver = (record, files) => {
  pending = { record, files };
};

/** The papers left for this record, once: taken, they are gone. */
export const takeHandOver = (record) => {
  if (!pending || pending.record !== record) return null;
  const files = pending.files;
  pending = null;
  return files;
};

/** What each paper is, and the record they point to (see SmartAddController). */
export const classifyPapers = async (files) => (await api("smart-add/classify", { method: "POST", body: { files } })).data;
