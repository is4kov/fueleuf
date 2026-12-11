import { useId } from 'react';

import styles from './ChoiceFieldset.module.css';

/**
 * A group of tick boxes (pick several) or round buttons (pick one), with a legend, an optional
 * hint and an error. Spread React Hook Form's `register(...)` into it: every input shares the
 * field, so tick boxes give an array of the ticked values and round buttons give one value.
 * @param {object} props
 * @param {string} props.legend - name of the group (translated)
 * @param {string} [props.hint] - help text under the legend (translated)
 * @param {Array<{ value: string, label: string }>} props.options - choices, in order (translated)
 * @param {'checkbox' | 'radio'} [props.type='checkbox'] - several (checkbox) or one (radio)
 * @param {string} [props.error] - error text (translated)
 * @returns {JSX.Element} the fieldset
 */
export default function ChoiceFieldset({
  legend,
  hint,
  options,
  type = 'checkbox',
  error,
  ...registration
}) {
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint && hintId, error && errorId].filter(Boolean).join(' ') || undefined;

  return (
    <fieldset
      className={styles.fieldset}
      data-invalid={error ? true : undefined}
      aria-describedby={describedBy}
    >
      <legend className={styles.legend}>{legend}</legend>
      {hint && (
        <p className={styles.hint} id={hintId}>
          {hint}
        </p>
      )}
      <div className={styles.options}>
        {options.map(({ value, label }) => (
          <label key={value} className={styles.option}>
            <input className={styles.input} type={type} value={value} {...registration} />
            <span>{label}</span>
          </label>
        ))}
      </div>
      {error && (
        <p className={styles.error} id={errorId}>
          {error}
        </p>
      )}
    </fieldset>
  );
}
