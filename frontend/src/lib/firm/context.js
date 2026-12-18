import { createContext, useContext } from "react";

export const FirmContext = createContext(null);

/**
 * Access to the law firm record.
 *
 * Section 1 of the specification requires the firm name to be stored once and
 * used everywhere it appears, so the header and every other consumer read it
 * from here rather than holding their own copy.
 */
export function useFirm() {
  const value = useContext(FirmContext);
  if (!value) {
    throw new Error("useFirm must be used inside FirmProvider");
  }
  return value;
}

/**
 * The name the firm's workspace goes by (Part II 11, Firm Branding): the
 * display name in the language being read, else the legal name in it, else
 * the other language's. The legal name itself stays on the firm's
 * papers and anything that has to carry it.
 */
export function firmDisplayName(firmInfo, language = "en") {
  const info = firmInfo || {};
  const english = info.displayNameEn || info.nameEn || "";
  const arabic = info.displayNameAr || info.nameAr || "";
  return language === "ar" ? arabic || english : english || arabic;
}
