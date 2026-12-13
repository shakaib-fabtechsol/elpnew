import { createContext } from "react";

/**
 * Set inside a SADEED page with a Contextual Sidebar (ProfileLayout): the
 * page's title is at the top already and the trail beside the sidebar, so
 * a section's own PageHeader draws only its buttons - on the title's row.
 */
export const InsideProfile = createContext(false);

/** The element on the page title's row that sections' buttons are drawn into. */
export const PROFILE_ACTIONS = "profile-section-actions";
