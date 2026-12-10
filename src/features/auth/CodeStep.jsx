import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import Button from '../../components/button/Button.jsx';
import FormAlert from '../../components/form/FormAlert.jsx';
import TextField from '../../components/form/TextField.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import { SIGN_IN_CODE_LENGTH, SIGN_IN_CODE_RESEND_SECONDS } from '../../constants/limits.js';
import { sendSignInCode, verifySignInCode } from '../../lib/auth/authApi.js';
import { authErrorKey } from '../../lib/auth/authErrorKey.js';
import { codeSchema, normalizeCode } from './signInSchemas.js';
import styles from './SignInPage.module.css';
import { useCountdown } from './useCountdown.js';

/**
 * Second sign-in step: the 6-digit code from the email. Typed or pasted codes are cleaned to
 * digits and sent as soon as all six are there. The code can be sent again after a cooldown.
 * @param {object} props
 * @param {string} props.email - where the code was sent
 * @param {() => void} props.onChangeEmail - back to the email step
 * @param {() => void} props.onSignedIn - called once the session has started
 * @returns {JSX.Element} the code form
 */
export default function CodeStep({ email, onChangeEmail, onSignedIn }) {
  const { t } = useTranslation(NAMESPACES.AUTH);
  const {
    register,
    handleSubmit,
    setValue,
    setFocus,
    formState: { errors },
  } = useForm({ resolver: zodResolver(codeSchema), defaultValues: { code: '' } });
  const { secondsLeft, restart } = useCountdown(SIGN_IN_CODE_RESEND_SECONDS);

  const verify = useMutation({
    mutationFn: ({ code }) => verifySignInCode(email, code),
    onSuccess: onSignedIn,
    onError: () => {
      setValue('code', '');
      setFocus('code');
    },
  });
  const resend = useMutation({
    mutationFn: () => sendSignInCode(email),
    onSuccess: () => {
      verify.reset();
      restart();
      setFocus('code');
    },
  });

  useEffect(() => setFocus('code'), [setFocus]);

  const submit = handleSubmit((values) => verify.mutate(values));
  const codeField = register('code', {
    onChange: (event) => {
      const code = normalizeCode(event.target.value);
      setValue('code', code);
      if (code.length === SIGN_IN_CODE_LENGTH && !verify.isPending) submit();
    },
  });
  const serverError = verify.error ?? resend.error;

  return (
    <form className={styles.form} noValidate onSubmit={submit}>
      <p className={styles.lead} role="status">
        {resend.isSuccess ? t('code.resent', { email }) : t('code.sent', { email })}
      </p>
      <TextField
        label={t('form.code')}
        hint={t('form.codeHint', { count: SIGN_IN_CODE_LENGTH })}
        type="text"
        inputMode="numeric"
        autoComplete="one-time-code"
        error={errors.code && t(errors.code.message, { count: SIGN_IN_CODE_LENGTH })}
        {...codeField}
      />
      <FormAlert>{serverError && t(authErrorKey(serverError))}</FormAlert>
      <Button type="submit" disabled={verify.isPending}>
        {verify.isPending ? t('code.checking') : t('code.submit')}
      </Button>
      <div className={styles.secondaryActions}>
        <Button
          variant="secondary"
          disabled={secondsLeft > 0 || resend.isPending}
          onClick={() => resend.mutate()}
        >
          {secondsLeft > 0 ? t('code.resendIn', { seconds: secondsLeft }) : t('code.resend')}
        </Button>
        <Button variant="text" onClick={onChangeEmail}>
          {t('code.changeEmail')}
        </Button>
      </div>
    </form>
  );
}
