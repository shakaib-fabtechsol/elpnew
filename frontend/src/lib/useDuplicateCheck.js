import { useEffect, useRef, useState } from "react";

/**
 * Runs `check` on what identifies the record, a moment after typing stops,
 * and keeps its matches. `inputs` is a plain object of the identifying
 * fields; nothing is checked while `enabled` is false or all are blank.
 */
export default function useDuplicateCheck(check, inputs, { enabled = true, delay = 600 } = {}) {
  const [matches, setMatches] = useState([]);
  const key = JSON.stringify(inputs);
  const checkRef = useRef(check);
  useEffect(() => {
    checkRef.current = check;
  }, [check]);
  useEffect(() => {
    const values = JSON.parse(key);
    const blank = !Object.values(values).some((value) => (Array.isArray(value) ? value.some((one) => String(one || "").trim()) : String(value ?? "").trim()));
    if (!enabled || blank) {
      const clear = setTimeout(() => setMatches([]), 0);
      return () => clearTimeout(clear);
    }
    let live = true;
    const timer = setTimeout(() => {
      checkRef
        .current(values)
        .then((found) => live && setMatches(found || []))
        .catch(() => live && setMatches([]));
    }, delay);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [key, enabled, delay]);
  return matches;
}
