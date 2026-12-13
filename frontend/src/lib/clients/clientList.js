import { clientsApi } from "@/lib/api/modules/clients";
import { getToken } from "@/lib/api/client";

/** The pictures a client can have on file: an individual's photo, a company's or entity's logo. */
const PICTURES = ["Profile Photo", "Company Logo", "Entity Logo"];

/** The client's latest photo or logo on file, or null. */
export const pictureOf = (client) =>
  [...(client?.documents || [])]
    .filter((paper) => PICTURES.includes(paper.type) && (paper.fileUrl || paper.downloadPath))
    .sort((a, b) => String(b.uploadedAt).localeCompare(String(a.uploadedAt)) || b.id - a.id)[0] || null;

/**
 * The client list as last read, kept for the visit - and only for the same
 * sign-in, so nobody signing in after someone else sees their list.
 *
 * It is read once in the background soon after the app opens, as the
 * Administration records are, so Clients opens on a ready table; the loading
 * effect is left for when the list is truly still on its way.
 */
let kept = null;
let reading = null;

export const keptClients = () => (kept && kept.token === getToken() ? kept.list : null);

/** Reads the list, sharing a read already on its way rather than starting another. */
export function readClients() {
  const token = getToken();
  if (reading && reading.token === token) return reading.promise;
  const promise = clientsApi
    .list()
    .then((list) => {
      if (getToken() === token) kept = { token, list };
      return list;
    })
    .finally(() => {
      if (reading?.promise === promise) reading = null;
    });
  reading = { token, promise };
  return promise;
}

/** Reads the list ahead, once the app's own first records are in. */
export function readClientsAhead(delay = 1500) {
  const timer = setTimeout(() => {
    if (getToken() && !keptClients()) readClients().catch(() => {});
  }, delay);
  return () => clearTimeout(timer);
}
