import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';

import Button from '../../components/button/Button.jsx';
import LoadingScreen from '../../components/feedback/LoadingScreen.jsx';
import FormAlert from '../../components/form/FormAlert.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import { INVITE_LIFETIME_HOURS } from '../../constants/limits.js';
import { QUERY_KEYS } from '../../constants/queryKeys.js';
import { ROUTES } from '../../constants/routes.js';
import { familyErrorKey } from '../../lib/family/familyErrorKey.js';
import { createInvite, revokeInvite } from '../../lib/family/inviteApi.js';
import { buildInviteUrl } from '../../lib/family/inviteUrl.js';
import { useActiveInvites } from '../../lib/family/useActiveInvites.js';
import { useMembership } from '../../lib/family/useMembership.js';
import { formatDateTime } from '../../lib/format/formatDateTime.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import styles from './FamilyPage.module.css';
import InviteLink from './InviteLink.jsx';

/**
 * Admin page for inviting relatives: create a single-use link (works for 1 day), send it through
 * the phone's share sheet or copy it, and revoke links that are still active. Onboarding opens it
 * right after the family is created (`state.fromOnboarding`), with a way on to the app.
 * @returns {JSX.Element} the invite page
 */
export default function InvitePage() {
  const { t, i18n } = useTranslation(NAMESPACES.FAMILY);
  usePageTitle(t('invite.title'));
  const location = useLocation();
  const { data: membership } = useMembership();
  const familyId = membership?.family.id;
  const invites = useActiveInvites(familyId);
  const queryClient = useQueryClient();
  const refreshInvites = () =>
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.activeInvites(familyId) });

  const create = useMutation({
    mutationFn: () => createInvite(familyId),
    onSettled: refreshInvites,
  });
  const revoke = useMutation({ mutationFn: revokeInvite, onSettled: refreshInvites });

  if (invites.error) throw invites.error;
  const error = create.error ?? revoke.error;
  // The new link is shown until it is revoked here.
  const newInvite = invites.data?.some((invite) => invite.id === create.data?.id) && create.data;

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t('invite.title')}</h1>
      <p>{t('invite.lead', { hours: INVITE_LIFETIME_HOURS })}</p>

      <FormAlert>{error && t(`common:${familyErrorKey(error)}`)}</FormAlert>

      {newInvite && (
        <InviteLink url={buildInviteUrl(newInvite.token)} familyName={membership.family.name} />
      )}
      <Button
        variant={newInvite ? 'secondary' : 'primary'}
        disabled={create.isPending}
        onClick={() => create.mutate()}
      >
        {create.isPending
          ? t('invite.creating')
          : t(newInvite ? 'invite.createAnother' : 'invite.create')}
      </Button>

      <section className={styles.section} aria-labelledby="invite-active">
        <h2 className={styles.sectionTitle} id="invite-active">
          {t('invite.active.title')}
        </h2>
        {invites.isPending ? (
          <LoadingScreen />
        ) : invites.data.length === 0 ? (
          <p className={styles.muted}>{t('invite.active.empty')}</p>
        ) : (
          <ul className={styles.list} aria-labelledby="invite-active">
            {invites.data.map((invite) => (
              <li key={invite.id} className={styles.member}>
                <div className={styles.memberRow}>
                  <span className={styles.memberName}>
                    {t('invite.active.until', {
                      time: formatDateTime(invite.expiresAt, i18n.resolvedLanguage),
                    })}
                  </span>
                  <Button
                    variant="secondary"
                    disabled={revoke.isPending}
                    aria-label={t('invite.active.revokeLabel', {
                      time: formatDateTime(invite.expiresAt, i18n.resolvedLanguage),
                    })}
                    onClick={() => revoke.mutate(invite.id)}
                  >
                    {t('invite.active.revoke')}
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <p className={styles.muted}>{t('invite.active.hint')}</p>
      </section>

      {location.state?.fromOnboarding ? (
        <Link className={styles.link} to={ROUTES.HOME}>
          {t('invite.continue')}
        </Link>
      ) : (
        <Link className={styles.link} to={ROUTES.FAMILY}>
          {t('invite.back')}
        </Link>
      )}
    </main>
  );
}
