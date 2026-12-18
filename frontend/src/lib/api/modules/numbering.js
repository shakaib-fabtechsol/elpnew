import { api } from "../client";

/**
 * The SADEED Numbering System's settings (Part II 17): each series' next
 * number, and each branch's case file code. Numbers themselves are only ever
 * handed out by the server.
 */
export const numberingApi = {
  async get() {
    return (await api("numbering")).data;
  },

  /** `series`: [{ key, start }]; `branches`: [{ id, caseCode, start }]. */
  async save(changes) {
    return (await api("numbering", { method: "PUT", body: changes })).data;
  },
};
