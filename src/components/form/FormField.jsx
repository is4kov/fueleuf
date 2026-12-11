import { useId } from 'react';

import styles from './FormField.module.css';

/**
 * The frame every form control shares: a visible label, an optional hint and an error, linked to
 * the control for screen readers through `aria-describedby`. The control itself is rendered by
 * `children`, which gets the props that connect it.
 * @param {object} props
 * @param {string} props.label - visible label (translated)
 * @param {string} [props.hint] - help text under the label (translated)
 * @param {string} [props.error] - error text (translated); marks the control invalid
 * @param {(control: { id: string, className: string, 'aria-invalid'?: true,
 *   'aria-describedby'?: string }) => import('react').ReactNode} props.children - renders the control
 * @returns {JSX.Element} the field
 */
export default function FormField({ label, hint, error, children }) {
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
      {children({
        id,
        className: styles.control,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy,
      })}
      {error && (
        <p className={styles.error} id={errorId}>
          {error}
        </p>
      )}
    </div>
  );
}
