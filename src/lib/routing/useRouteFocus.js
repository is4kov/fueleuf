import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';

/** The heading that receives focus after navigation. */
const HEADING_SELECTOR = 'main h1';

/**
 * Makes a heading focusable by script and focuses it.
 * @param {HTMLElement} heading - the page's `<h1>`
 */
function focusHeading(heading) {
  heading.setAttribute('tabindex', '-1');
  heading.focus();
}

/**
 * After each in-app navigation, moves focus to the page's `<h1>` so keyboard and
 * screen reader users start at the new content (a single-page app does not do this by itself).
 * When the page is not there yet (a guard is still loading the session or family), it waits for
 * the heading to appear. The first render is skipped, so the browser keeps its normal focus on
 * app start.
 */
export function useRouteFocus() {
  const { pathname } = useLocation();
  const isFirstRender = useRef(true);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return undefined;
    }
    const heading = document.querySelector(HEADING_SELECTOR);
    if (heading) {
      focusHeading(heading);
      return undefined;
    }
    const observer = new MutationObserver(() => {
      const appeared = document.querySelector(HEADING_SELECTOR);
      if (!appeared) return;
      observer.disconnect();
      focusHeading(appeared);
    });
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [pathname]);
}
