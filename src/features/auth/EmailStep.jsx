import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import Button from '../../components/button/Button.jsx';
import FormAlert from '../../components/form/FormAlert.jsx';
import TextField from '../../components/form/TextField.jsx';
import { ACCESS_PASSWORD_ERRORS } from '../../constants/auth.js';
import { NAMESPACES } from '../../constants/i18n.js';
import { sendSignInCode } from '../../lib/auth/authApi.js';
import { authErrorKey } from '../../lib/auth/authErrorKey.js';
import { emailSchema } from './signInSchemas.js';
import styles from './SignInPage.module.css';

const ACCESS_REFUSALS = new Set(Object.values(ACCESS_PASSWORD_ERRORS));

/**
 * Email step: the email, then a code is sent to it. The access password from the screen before
 * (or the invite token) goes along, so the server can let a new email in (#29).
 * @param {object} props
 * @param {(email: string) => void} props.onSent - called with the trimmed email once sent
 * @param {string} [props.accessPassword] - the password entered on the screen before
 * @param {string} [props.inviteToken] - token of the invite link the person came from
 * @param {(errorKey: string) => void} props.onAccessRefused - the server refused the password
 *   for a new email (e.g. it was changed meanwhile): back to the password screen
 * @returns {JSX.Element} the email form
 */
export default function EmailStep({ onSent, accessPassword, inviteToken, onAccessRefused }) {
  const { t } = useTranslation(NAMESPACES.AUTH);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(emailSchema), defaultValues: { email: '' } });
  const send = useMutation({
    mutationFn: ({ email }) => sendSignInCode(email, { accessPassword, inviteToken }),
    onSuccess: (_data, { email }) => onSent(email),
    onError: (error) => {
      if (ACCESS_REFUSALS.has(error?.message)) onAccessRefused(authErrorKey(error));
    },
  });

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={handleSubmit((values) => send.mutate(values))}
    >
      <p className={styles.lead}>{t('email.lead')}</p>
      <TextField
        label={t('form.email')}
        type="email"
        autoComplete="email"
        inputMode="email"
        autoCapitalize="none"
        spellCheck={false}
        error={errors.email && t(errors.email.message)}
        {...register('email')}
      />
      <FormAlert>{send.error && t(authErrorKey(send.error))}</FormAlert>
      <Button type="submit" disabled={send.isPending}>
        {send.isPending ? t('email.sending') : t('email.submit')}
      </Button>
    </form>
  );
}
