---
paths:
  - "src/**/*.css"
---

# Styling

- Pure CSS only. CSS Modules (`Component.module.css`) plus design tokens as CSS custom properties in `src/styles/tokens.css`. No CSS frameworks, no CSS-in-JS, no inline style objects except for truly dynamic values.
- Styling constants (colours, spacing, font sizes, radii, breakpoints, z-indexes) are CSS custom properties in one tokens file (`src/styles/tokens.css`). Components use `var(--color-primary)`, never raw hex values or pixel sizes that belong to the design system.
- Mobile first: base styles for phones, `min-width` media queries (breakpoints from tokens) for larger screens.
- Support light and dark mode through tokens (`prefers-color-scheme`), not per-component overrides.
- Class names in camelCase inside CSS Modules (`.submitButton`), so they read well as `styles.submitButton`.
- Colour and size choices must meet the contrast and touch-target rules in [a11y.md](a11y.md).
