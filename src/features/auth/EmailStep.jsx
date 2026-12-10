import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import Button from '../../components/button/Button.jsx';
import FormAlert from '../../components/form/FormAlert.jsx';
import TextField from '../../components/form/TextField.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import { sendSignInCode } from '../../lib/auth/authApi.js';
import { authErrorKey } from '../../lib/auth/authErrorKey.js';
import { emailSchema } from './signInSchemas.js';
import styles from './SignInPage.module.css';

/**
 * First sign-in step: the email, then a code is sent to it.
 * @param {{ onSent: (email: string) => void }} props - called with the trimmed email once sent
 * @returns {JSX.Element} the email form
 */
export default function EmailStep({ onSent }) {
  const { t } = useTranslation(NAMESPACES.AUTH);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(emailSchema), defaultValues: { email: '' } });
  const send = useMutation({
    mutationFn: ({ email }) => sendSignInCode(email),
    onSuccess: (_data, { email }) => onSent(email),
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
