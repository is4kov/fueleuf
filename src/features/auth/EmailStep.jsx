import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import Button from '../../components/button/Button.jsx';
import FormAlert from '../../components/form/FormAlert.jsx';
import TextField from '../../components/form/TextField.jsx';
import { APP_NAME } from '../../constants/app.js';
import { ACCESS_PASSWORD_ERRORS } from '../../constants/auth.js';
import { NAMESPACES } from '../../constants/i18n.js';
import { sendSignInCode } from '../../lib/auth/authApi.js';
import { authErrorKey } from '../../lib/auth/authErrorKey.js';
import { emailSchema, emailWithAccessPasswordSchema } from './signInSchemas.js';
import styles from './SignInPage.module.css';

const emailResolver = zodResolver(emailSchema);
const emailWithAccessPasswordResolver = zodResolver(emailWithAccessPasswordSchema);

/**
 * First sign-in step: the email, then a code is sent to it. A new email needs the access password
 * (#29): when the server says so, the password field appears and the same button sends again.
 * Coming from an invite link, the invite token is sent along and no password is asked.
 * @param {object} props
 * @param {(email: string) => void} props.onSent - called with the trimmed email once sent
 * @param {string} [props.inviteToken] - token of the invite link the person came from
 * @returns {JSX.Element} the email form
 */
export default function EmailStep({ onSent, inviteToken }) {
  const { t } = useTranslation(NAMESPACES.AUTH);
  const [needsPassword, setNeedsPassword] = useState(false);
  const {
    register,
    handleSubmit,
    setFocus,
    formState: { errors },
  } = useForm({
    defaultValues: { email: '', accessPassword: '' },
    context: { needsPassword },
    resolver: (values, context, options) =>
      (context?.needsPassword ? emailWithAccessPasswordResolver : emailResolver)(
        values,
        context,
        options,
      ),
  });
  const send = useMutation({
    mutationFn: ({ email, accessPassword }) =>
      sendSignInCode(email, {
        accessPassword: needsPassword ? accessPassword : undefined,
        inviteToken,
      }),
    onSuccess: (_data, { email }) => onSent(email),
    onError: (error) => {
      if (error?.message === ACCESS_PASSWORD_ERRORS.REQUIRED) setNeedsPassword(true);
    },
  });

  useEffect(() => {
    if (needsPassword) setFocus('accessPassword');
  }, [needsPassword, setFocus]);

  const sendError = send.error && authErrorKey(send.error);
  const isAccessError =
    send.error?.message === ACCESS_PASSWORD_ERRORS.REQUIRED ||
    send.error?.message === ACCESS_PASSWORD_ERRORS.WRONG;
  const passwordError = errors.accessPassword
    ? t(errors.accessPassword.message)
    : send.error?.message === ACCESS_PASSWORD_ERRORS.WRONG
      ? t(sendError)
      : undefined;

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
      {needsPassword && (
        <TextField
          label={t('form.accessPassword')}
          hint={t('form.accessPasswordHint', { appName: APP_NAME })}
          type="password"
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          error={passwordError}
          {...register('accessPassword')}
        />
      )}
      <FormAlert>{sendError && !isAccessError && t(sendError)}</FormAlert>
      <Button type="submit" disabled={send.isPending}>
        {send.isPending ? t('email.sending') : t('email.submit')}
      </Button>
    </form>
  );
}
