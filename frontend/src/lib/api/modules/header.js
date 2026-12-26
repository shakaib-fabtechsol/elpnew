import { api } from "@/lib/api/client";

/**
 * The Global Header's tools (Global Header & Navigation v2.0), each reading
 * its original records on the server: timers and time entries, the central
 * tasks, appointments, the Inbox, search and SADEED AI.
 */
const post = (path, body = {}) => api(path, { method: "POST", body }).then((j) => j.data);
const patch = (path, body) => api(path, { method: "PATCH", body }).then((j) => j.data);
const get = (path) => api(path).then((j) => j.data);
const query = (params) => {
  const pairs = Object.entries(params || {}).filter(([, value]) => value !== undefined && value !== null && value !== "");
  return pairs.length ? "?" + new URLSearchParams(pairs).toString() : "";
};

export const timersApi = {
  state: () => get("timers"),
  start: (fileNo, description) => post("timers", { file_no: fileNo, description: description || null }),
  pause: (id) => post("timers/" + id + "/pause"),
  resume: (id) => post("timers/" + id + "/resume"),
  toggle: (id) => post("timers/" + id + "/toggle"),
  save: (id, { description, billable, fileNo }) => post("timers/" + id + "/save", { description, billable, ...(fileNo ? { file_no: fileNo } : {}) }),
  discard: (id) => api("timers/" + id, { method: "DELETE" }).then((j) => j.data),
  entries: (params) => get("time-entries" + query(params)),
  amend: (id, changes) => patch("time-entries/" + id, changes),
  amendments: (id) => get("time-entries/" + id + "/amendments"),
};

export const tasksApi = {
  list: (params) => get("tasks" + query(params)),
  summary: () => get("tasks/summary"),
  create: (task) => post("tasks", task),
  update: (id, changes) => patch("tasks/" + id, changes),
  remove: (id) => api("tasks/" + id, { method: "DELETE" }),
};

export const appointmentsApi = {
  list: (from, to) => get("appointments" + query({ from, to })),
  create: (row) => post("appointments", row),
  update: (id, changes) => patch("appointments/" + id, changes),
  remove: (id) => api("appointments/" + id, { method: "DELETE" }),
};

export const messagesApi = {
  list: (params) => get("messages" + query(params)),
  summary: () => get("messages/summary"),
  recipients: () => get("messages/recipients"),
  send: (message) => post("messages", message),
  read: (id) => post("messages/" + id + "/read"),
  associate: (id, relatedType, relatedRef) => patch("messages/" + id, { related_type: relatedType || null, related_ref: relatedRef || null }),
  feedback: (kind, body, page) => post("feedback", { kind, body, page }),
};

export const searchApi = {
  find: (q) => get("search" + query({ q })),
};

export const sadeedAiApi = {
  ask: (message, conversationId, capability) => post("ai/assistant", { message, conversation_id: conversationId || null, capability: capability || null }),
  smartCreate: (text) => post("ai/smart-create", { text }),
  conversations: () => get("ai/conversations"),
  conversation: (id) => get("ai/conversations/" + id),
};

/** Seconds as H:MM:SS - or MM:SS under an hour - for the timer. */
export function clock(seconds, { long = false } = {}) {
  const s = Math.max(0, Math.floor(seconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const two = (n) => String(n).padStart(2, "0");
  return h || long ? two(h) + ":" + two(m) + ":" + two(sec) : two(m) + ":" + two(sec);
}
