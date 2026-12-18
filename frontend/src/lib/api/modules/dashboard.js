import { api } from "../client";

/**
 * The Firm Dashboard (Part III): which categories the user may open, and one
 * category's figures for the chosen filters. Everything is worked out on the
 * server from the records each time it is asked.
 */
export const dashboardApi = {
  async categories() {
    return (await api("dashboard/firm")).data;
  },

  /** `query`: { period, from, to, branch, client, department, employee } - blanks are left out. */
  async category(key, query) {
    const clean = Object.fromEntries(Object.entries(query || {}).filter(([, v]) => v !== null && v !== undefined && v !== ""));
    return (await api("dashboard/firm/" + key, { query: clean })).data;
  },
};
