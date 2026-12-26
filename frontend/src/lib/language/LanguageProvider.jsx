import { useEffect, useState } from "react";
import { LanguageContext } from "./context";
import { setPreference, usePreference } from "@/lib/preferences";

const STORAGE_KEY = "yands.language";

/** What was chosen last time, or English on a first visit. */
function stored() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) || "en";
  } catch {
    // Private windows and blocked site data throw rather than return null.
    return "en";
  }
}

/**
 * Holds the language the interface is read in.
 *
 * Each person's own choice (Global Header 9.10 and 9.11): kept with their
 * preferences on the server, so it follows them to another device and never
 * changes anybody else's. The browser keeps a copy only so the sign-in page,
 * shown before anybody is known, opens in the language last used here.
 */
export default function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(stored);
  const [kept] = usePreference("language");

  // Signed in: the language this person chose, wherever they chose it.
  useEffect(() => {
    if ((kept === "en" || kept === "ar") && kept !== language) {
      setLanguageState(kept);
      try {
        window.localStorage.setItem(STORAGE_KEY, kept);
      } catch {
        // The server holds it; the copy here is a courtesy.
      }
    }
    // Only when the kept choice changes: a choice made here is sent up below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kept]);

  /**
   * The document itself is told which language it is in, and which way it
   * runs.
   *
   * Translating the words is only half of it: every logical property in the
   * stylesheet - the rule beside a section title, the side a label starts on,
   * which end a number sits at - reads its direction from here. Set on the
   * document rather than on a wrapper so that menus, dialogs and tooltips,
   * which render outside the app's own tree, turn round with everything else.
   *
   * en-GB rather than plain en: it is what makes the browser's own date
   * fields read and accept DD/MM/YYYY.
   */
  useEffect(() => {
    const root = document.documentElement;
    root.lang = language === "ar" ? "ar" : "en-GB";
    root.dir = language === "ar" ? "rtl" : "ltr";
  }, [language]);

  const setLanguage = (next) => {
    setLanguageState(next);
    setPreference("language", next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Nothing to do: the choice still holds for this session.
    }
  };

  return (
    <LanguageContext value={{ language, setLanguage }}>
      {children}
    </LanguageContext>
  );
}
