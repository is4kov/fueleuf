import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { Link, useNavigate, useParams } from 'react-router';

import Button from '../../components/button/Button.jsx';
import LoadingScreen from '../../components/feedback/LoadingScreen.jsx';
import FormAlert from '../../components/form/FormAlert.jsx';
import TextField from '../../components/form/TextField.jsx';
import { INVITE_STATUS } from '../../constants/family.js';
import { NAMESPACES } from '../../constants/i18n.js';
import { DISPLAY_NAME_MAX_LENGTH } from '../../constants/limits.js';
import { QUERY_KEYS } from '../../constants/queryKeys.js';
import { ROUTES } from '../../constants/routes.js';
import { useAuth } from '../../lib/auth/useAuth.js';
import { useSignOut } from '../../lib/auth/useSignOut.js';
import { acceptInvite, fetchInvite } from '../../lib/family/inviteApi.js';
import { inviteErrorKey } from '../../lib/family/inviteErrorKey.js';
import { useMembership } from '../../lib/family/useMembership.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import { joinSchema } from './joinSchema.js';
import styles from './JoinFamilyPage.module.css';

/**
 * Opened from an invite link (`/invite/:token`), after sign-in. Shows which family the link leads
 * to; the person enters their name and joins as a member. Explains instead when the link no longer
 * works or the person is already in a family (one family per person for now).
 * @returns {JSX.Element} the join page
 */
export default function JoinFamilyPage() {
  const { t } = useTranslation(NAMESPACES.INVITE);
  usePageTitle(t('title'));
  const { token } = useParams();
  const { user } = useAuth();
  const membership = useMembership();
  const invite = useQuery({
    queryKey: QUERY_KEYS.invite(token),
    queryFn: () => fetchInvite(token),
    enabled: membership.isSuccess && !membership.data,
  });

  if (membership.error) throw membership.error;
  if (invite.error) throw invite.error;

  let content;
  if (membership.isPending || (!membership.data && invite.isPending)) {
    content = <LoadingScreen />;
  } else if (membership.data) {
    content = <Notice text={t('alreadyInFamily', { familyName: membership.data.family.name })} />;
  } else if (invite.data?.status !== INVITE_STATUS.VALID) {
    content = <Notice text={t(`unusable.${invite.data?.status ?? 'notFound'}`)} />;
  } else {
    content = <JoinForm token={token} familyName={invite.data.familyName} />;
  }

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t('title')}</h1>
      {content}
      <AccountLine email={user?.email} />
    </main>
  );
}

/**
 * Why the person cannot join, and the way on.
 * @param {{ text: string }} props - the translated explanation
 * @returns {JSX.Element} the notice
 */
function Notice({ text }) {
  const { t } = useTranslation(NAMESPACES.INVITE);
  return (
    <>
      <p>{text}</p>
      <Link className={styles.link} to={ROUTES.HOME}>
        {t('continue')}
      </Link>
    </>
  );
}

/**
 * The person's name and the "Join" button. On success the membership is reloaded and the app opens.
 * @param {{ token: string, familyName: string }} props - the link's token and family
 * @returns {JSX.Element} the form
 */
function JoinForm({ token, familyName }) {
  const { t } = useTranslation(NAMESPACES.INVITE);
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm({ resolver: zodResolver(joinSchema), defaultValues: { displayName: '' } });
  const join = useMutation({
    mutationFn: ({ displayName }) => acceptInvite({ token, displayName }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: QUERY_KEYS.membership(user.id) });
      navigate(ROUTES.HOME, { replace: true });
    },
  });

  return (
    <>
      <p>{t('lead', { familyName })}</p>
      <form
        className={styles.form}
        noValidate
        onSubmit={handleSubmit((values) => join.mutate(values))}
      >
        <TextField
          label={t('form.displayName')}
          hint={t('form.displayNameHint')}
          autoComplete="given-name"
          maxLength={DISPLAY_NAME_MAX_LENGTH}
          error={
            errors.displayName && t(errors.displayName.message, { max: DISPLAY_NAME_MAX_LENGTH })
          }
          {...register('displayName')}
        />
        <FormAlert>{join.error && t(`common:${inviteErrorKey(join.error)}`)}</FormAlert>
        <Button type="submit" disabled={join.isPending}>
          {join.isPending ? t('form.joining') : t('form.submit')}
        </Button>
      </form>
    </>
  );
}

/**
 * Which account is signed in, with a way out, in case the link was opened with the wrong email.
 * @param {{ email?: string }} props - the signed-in email
 * @returns {JSX.Element} the account line
 */
function AccountLine({ email }) {
  const { t } = useTranslation(NAMESPACES.INVITE);
  const signOut = useSignOut();
  return (
    <p className={styles.account}>
      {t('account', { email })}{' '}
      <Button variant="text" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
        {t('common:actions.signOut')}
      </Button>
    </p>
  );
}
