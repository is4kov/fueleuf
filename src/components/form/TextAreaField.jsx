import FormField from './FormField.jsx';

/**
 * Labelled multi-line text box with an optional hint and error. Spread React Hook Form's
 * `register(...)` result into it.
 * @param {object} props
 * @param {string} props.label - visible label (translated)
 * @param {string} [props.hint] - help text under the label (translated)
 * @param {string} [props.error] - error text (translated); marks the box invalid
 * @param {import('react').Ref<HTMLTextAreaElement>} [props.ref] - textarea ref (from `register`)
 * @returns {JSX.Element} the field
 */
export default function TextAreaField({ label, hint, error, ref, ...textAreaProps }) {
  return (
    <FormField label={label} hint={hint} error={error}>
      {(control) => <textarea ref={ref} rows={3} {...control} {...textAreaProps} />}
    </FormField>
  );
}
