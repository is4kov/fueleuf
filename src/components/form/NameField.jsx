import { useTranslation } from 'react-i18next';

import { NAME_MIN_LENGTH } from '../../constants/limits.js';
import TextField from './TextField.jsx';

/**
 * Text input for a member's or a family's name, with the messages of the name rules
 * (`src/lib/family/nameRules.js`). The input has no `maxlength` of its own: it would cut a long name
 * without a word, also in the middle of a combined emoji. Spread React Hook Form's `register(...)` result into it.
 * @param {object} props - `TextField` props (label, hint, autoComplete...), and:
 * @param {number} props.maxLength - most characters the name may have, for the message
 * @param {{ message?: string }} [props.error] - the field's validation error; its message is a key
 *   under `common:names`
 * @returns {JSX.Element} the field
 */
export default function NameField({ maxLength, error, ...props }) {
  const { t } = useTranslation();
  return (
    <TextField
      {...props}
      error={
        error && t(`common:names.${error.message}`, { count: NAME_MIN_LENGTH, max: maxLength })
      }
    />
  );
}
