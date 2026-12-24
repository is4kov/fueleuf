import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router';

import Button from '../../components/button/Button.jsx';
import FormAlert from '../../components/form/FormAlert.jsx';
import NameField from '../../components/form/NameField.jsx';
import { APP_NAME } from '../../constants/app.js';
import { NAMESPACES } from '../../constants/i18n.js';
import { DISPLAY_NAME_MAX_LENGTH, FAMILY_NAME_MAX_LENGTH } from '../../constants/limits.js';
import { QUERY_KEYS } from '../../constants/queryKeys.js';
import { ROUTES } from '../../constants/routes.js';
import { useAuth } from '../../lib/auth/useAuth.js';
import { useSignOut } from '../../lib/auth/useSignOut.js';
import { createFamily } from '../../lib/family/familyApi.js';
import { familyErrorKey } from '../../lib/family/familyErrorKey.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import { onboardingSchema } from './onboardingSchema.js';
import styles from './OnboardingPage.module.css';

/**
 * First screen after sign-in for someone without a family: their own name and the family's name.
 * Creating the family makes them its admin; the next steps are the first car (the new car page,
 * skippable) and inviting relatives (the invite page). Someone who was invited should open their
 * link instead, which the page says.
 * @returns {JSX.Element} the onboarding page
 */
export default function OnboardingPage() {
  const { t } = useTranslation(NAMESPACES.ONBOARDING);
  usePageTitle(t('title'));
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const signOut = useSignOut();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(onboardingSchema),
    defaultValues: { displayName: '', familyName: '' },
  });
  const create = useMutation({
    mutationFn: createFamily,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.membership(user.id) });
      navigate(ROUTES.CAR_NEW, { replace: true, state: { fromOnboarding: true } });
    },
  });

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t('heading', { appName: APP_NAME })}</h1>
      <p className={styles.lead}>{t('lead')}</p>
      <p className={styles.lead}>{t('invited')}</p>
      <form
        className={styles.form}
        noValidate
        onSubmit={handleSubmit((values) => create.mutate(values))}
      >
        <NameField
          label={t('form.displayName')}
          hint={t('form.displayNameHint')}
          autoComplete="given-name"
          maxLength={DISPLAY_NAME_MAX_LENGTH}
          error={errors.displayName}
          {...register('displayName')}
        />
        <NameField
          label={t('form.familyName')}
          hint={t('form.familyNameHint')}
          autoComplete="off"
          maxLength={FAMILY_NAME_MAX_LENGTH}
          error={errors.familyName}
          {...register('familyName')}
        />
        <FormAlert>{create.error && t(`common:${familyErrorKey(create.error)}`)}</FormAlert>
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? t('form.creating') : t('form.submit')}
        </Button>
      </form>
      <p className={styles.account}>
        {t('account', { email: user?.email })}{' '}
        <Button variant="text" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
          {t('common:actions.signOut')}
        </Button>
      </p>
    </main>
  );
}
