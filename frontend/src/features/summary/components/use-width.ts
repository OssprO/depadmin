import { useEffect, useRef, useState } from 'react';

/**
 * The width of an element, in pixels, to draw a chart at its real size, so its text is never
 * scaled. Until it is measured, and where there is no ResizeObserver (jsdom), `fallback`.
 */
export function useWidth<T extends HTMLElement>(fallback = 320) {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    // It reports the size as soon as it starts observing, then on every change.
    const observer = new ResizeObserver(([entry]) => {
      const measured = Math.floor(entry?.contentRect.width ?? 0);
      if (measured > 0) setWidth(measured);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}
