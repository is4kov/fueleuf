import { useId } from 'react';

import styles from './ChoiceFieldset.module.css';

/**
 * One tick box with its label and an optional hint, e.g. `expenses:form.fullTank`. Spread React Hook Form's
 * `register(...)` into it; the value is true or false.
 * @param {object} props
 * @param {string} props.label - text next to the box (translated)
 * @param {string} [props.hint] - help text under it (translated)
 * @param {import('react').Ref<HTMLInputElement>} [props.ref] - input ref (from `register`)
 * @returns {JSX.Element} the field
 */
export default function CheckboxField({ label, hint, ref, ...inputProps }) {
  const hintId = `${useId()}-hint`;

  return (
    <div className={styles.fieldset}>
      <label className={styles.option}>
        <input
          ref={ref}
          className={styles.input}
          type="checkbox"
          aria-describedby={hint ? hintId : undefined}
          {...inputProps}
        />
        <span>{label}</span>
      </label>
      {hint && (
        <p className={styles.hint} id={hintId}>
          {hint}
        </p>
      )}
    </div>
  );
}
