import FormField from './FormField.jsx';

/**
 * Labelled text input with an optional hint and error. Spread React Hook Form's `register(...)`
 * result into it.
 * @param {object} props
 * @param {string} props.label - visible label (translated)
 * @param {string} [props.hint] - help text under the label (translated)
 * @param {string} [props.error] - error text (translated); marks the input invalid
 * @param {import('react').Ref<HTMLInputElement>} [props.ref] - input ref (from `register`)
 * @returns {JSX.Element} the field
 */
export default function TextField({ label, hint, error, ref, ...inputProps }) {
  return (
    <FormField label={label} hint={hint} error={error}>
      {(control) => <input ref={ref} {...control} {...inputProps} />}
    </FormField>
  );
}
