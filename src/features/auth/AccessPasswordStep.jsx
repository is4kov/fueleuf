import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import Button from '../../components/button/Button.jsx';
import FormAlert from '../../components/form/FormAlert.jsx';
import TextField from '../../components/form/TextField.jsx';
import { APP_NAME } from '../../constants/app.js';
import { NAMESPACES } from '../../constants/i18n.js';
import { ACCESS_PASSWORD_LOCK_MINUTES } from '../../constants/limits.js';
import { checkAccessPassword } from '../../lib/auth/authApi.js';
import { authErrorKey } from '../../lib/auth/authErrorKey.js';
import { accessPasswordSchema } from './signInSchemas.js';
import styles from './SignInPage.module.css';

const WRONG_KEY = 'errors.accessPasswordWrong';

/**
 * The first thing a signed-out visitor sees (#63): only the access password. The server says
 * whether it is right (with a limit on wrong tries); the email step follows the right one.
 * @param {object} props
 * @param {(password: string) => void} props.onPassed - called with the right (trimmed) password
 * @param {string} [props.errorKey] - `auth` key of a message to show at once, e.g. when the code
 *   request was refused because the password changed meanwhile
 * @returns {JSX.Element} the password form
 */
export default function AccessPasswordStep({ onPassed, errorKey }) {
  const { t } = useTranslation(NAMESPACES.AUTH);
  const {
    register,
    handleSubmit,
    setError,
    setFocus,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(accessPasswordSchema),
    defaultValues: { accessPassword: '' },
  });
  const check = useMutation({
    mutationFn: ({ accessPassword }) => checkAccessPassword(accessPassword),
    onSuccess: (isRight, { accessPassword }) => {
      if (isRight) onPassed(accessPassword);
      else setError('accessPassword', { message: WRONG_KEY }, { shouldFocus: true });
    },
  });

  useEffect(() => {
    if (errorKey) setError('accessPassword', { message: errorKey });
    setFocus('accessPassword');
  }, [errorKey, setError, setFocus]);

  return (
    <form
      className={styles.form}
      noValidate
      onSubmit={handleSubmit((values) => check.mutate(values))}
    >
      <TextField
        label={t('form.accessPassword')}
        hint={t('form.accessPasswordHint', { appName: APP_NAME })}
        type="password"
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        error={errors.accessPassword && t(errors.accessPassword.message)}
        {...register('accessPassword')}
      />
      <FormAlert>
        {check.error && t(authErrorKey(check.error), { minutes: ACCESS_PASSWORD_LOCK_MINUTES })}
      </FormAlert>
      <Button type="submit" disabled={check.isPending}>
        {check.isPending ? t('password.checking') : t('password.submit')}
      </Button>
    </form>
  );
}
