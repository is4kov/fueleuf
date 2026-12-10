import { useId } from 'react';

import styles from './TextField.module.css';

/**
 * Labelled text input with an optional hint and error, linked for screen readers through
 * `aria-describedby`. Spread React Hook Form's `register(...)` result into it.
 * @param {object} props
 * @param {string} props.label - visible label (translated)
 * @param {string} [props.hint] - help text under the label (translated)
 * @param {string} [props.error] - error text (translated); marks the input invalid
 * @param {import('react').Ref<HTMLInputElement>} [props.ref] - input ref (from `register`)
 * @returns {JSX.Element} the field
 */
export default function TextField({ label, hint, error, ref, ...inputProps }) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={styles.field}>
      <label className={styles.label} htmlFor={id}>
        {label}
      </label>
      {hint && (
        <p className={styles.hint} id={hintId}>
          {hint}
        </p>
      )}
      <input
        className={styles.input}
        id={id}
        ref={ref}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        {...inputProps}
      />
      {error && (
        <p className={styles.error} id={errorId}>
          {error}
        </p>
      )}
    </div>
  );
}
