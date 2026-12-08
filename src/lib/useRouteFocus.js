import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

/**
 * After each in-app navigation, moves focus to the page's `<h1>` so keyboard and
 * screen reader users start at the new content (a single-page app does not do this by itself).
 * The first render is skipped, so the browser keeps its normal focus on app start.
 */
export function useRouteFocus() {
  const { pathname } = useLocation();
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const heading = document.querySelector('main h1');
    if (!heading) return;
    heading.setAttribute('tabindex', '-1');
    heading.focus();
  }, [pathname]);
}
