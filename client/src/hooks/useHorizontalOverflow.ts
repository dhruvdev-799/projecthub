import { DependencyList, useEffect, useRef, useState } from 'react';

/**
 * Tracks whether a horizontally scrollable element has hidden content to the
 * left or right, so the UI can hint that it scrolls sideways.
 * `deps` should change whenever the element is (re)mounted.
 */
export const useHorizontalOverflow = <T extends HTMLElement>(
  deps: DependencyList
) => {
  const ref = useRef<T>(null);
  const [overflow, setOverflow] = useState({ left: false, right: false });

  useEffect(() => {
    const element = ref.current;
    if (!element) return undefined;

    const update = () => {
      const left = element.scrollLeft > 1;
      const right =
        element.scrollLeft + element.clientWidth < element.scrollWidth - 1;
      setOverflow((prev) =>
        prev.left === left && prev.right === right ? prev : { left, right }
      );
    };

    update();
    element.addEventListener('scroll', update, { passive: true });

    let observer: ResizeObserver | undefined;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(update);
      observer.observe(element);
      Array.from(element.children).forEach((child) => observer?.observe(child));
    }

    return () => {
      element.removeEventListener('scroll', update);
      observer?.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return { ref, overflow };
};
