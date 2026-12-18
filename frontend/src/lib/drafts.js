import { api } from "@/lib/api/client";

/**
 * Save Draft, kept on the server under the person who saved it (SADEED
 * Design System, Part I 6.2): there after signing out, and on any device.
 * Only ever on purpose - SADEED never saves a draft by itself.
 *
 * Uploaded files are not part of a draft; the form says so where it has them.
 */
export async function saveDraft(key, payload, label) {
  const json = await api("drafts", { method: "PUT", body: { key, label, payload } });
  return json.data;
}

/** The draft kept under `key`, or null: { payload, label, savedAt }. */
export async function loadDraft(key) {
  try {
    const json = await api("drafts/one", { query: { key } });
    return json.data || null;
  } catch {
    return null;
  }
}

/** Gone once submitted or discarded on purpose. */
export async function deleteDraft(key) {
  try {
    await api("drafts", { method: "DELETE", query: { key } });
  } catch {
    // Not reached this time; the next Save Draft or submit replaces it.
  }
}
