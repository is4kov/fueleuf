import FormField from './FormField.jsx';

/**
 * Labelled drop-down list with an optional hint and error. Spread React Hook Form's
 * `register(...)` result into it.
 * @param {object} props
 * @param {string} props.label - visible label (translated)
 * @param {string} [props.hint] - help text under the label (translated)
 * @param {string} [props.error] - error text (translated); marks the list invalid
 * @param {Array<{ value: string, label: string }>} props.options - choices, in order (translated)
 * @param {string} [props.placeholder] - first, empty choice, e.g. `expenses:form.choose` (translated)
 * @param {import('react').Ref<HTMLSelectElement>} [props.ref] - select ref (from `register`)
 * @returns {JSX.Element} the field
 */
export default function SelectField({
  label,
  hint,
  error,
  options,
  placeholder,
  ref,
  ...selectProps
}) {
  return (
    <FormField label={label} hint={hint} error={error}>
      {(control) => (
        <select ref={ref} {...control} {...selectProps}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </FormField>
  );
}
