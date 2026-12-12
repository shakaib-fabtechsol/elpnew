import { useEffect, useState } from "react";

/**
 * Whether a loading state has gone on long enough to show it.
 *
 * The shimmer on tables and summary cards is there so a slow load does not
 * look like a broken page. A load that finishes in a moment should not flash
 * it at all, so it appears only once loading has lasted `delay` ms. Until
 * then the space is held empty, so nothing jumps when the data arrives.
 */
export default function useShowLoading(loading, delay = 400) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!loading) return undefined;
    const timer = setTimeout(() => setSlow(true), delay);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [loading, delay]);
  return loading && slow;
}
