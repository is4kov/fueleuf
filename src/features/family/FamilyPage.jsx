import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import LoadingScreen from '../../components/feedback/LoadingScreen.jsx';
import FormAlert from '../../components/form/FormAlert.jsx';
import { MEMBER_ACTIONS, MEMBER_ROLES } from '../../constants/family.js';
import { NAMESPACES } from '../../constants/i18n.js';
import { QUERY_KEYS } from '../../constants/queryKeys.js';
import { ROUTES } from '../../constants/routes.js';
import { useAuth } from '../../lib/auth/useAuth.js';
import { deactivateMember, transferAdmin } from '../../lib/family/familyApi.js';
import { familyErrorKey } from '../../lib/family/familyErrorKey.js';
import { useFamilyMembers } from '../../lib/family/useFamilyMembers.js';
import { useMembership } from '../../lib/family/useMembership.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import styles from './FamilyPage.module.css';
import MemberItem from './MemberItem.jsx';

/** What each confirmed member action calls. */
const ACTION_CALLS = Object.freeze({
  [MEMBER_ACTIONS.HAND_OVER]: (member) => transferAdmin(member.id),
  [MEMBER_ACTIONS.DEACTIVATE]: (member) => deactivateMember(member.id),
});

/**
 * The family's members and who the admin is. The admin invites relatives (link to the invite page),
 * hands the admin role to another member, and removes (deactivates) members; their records stay.
 * @returns {JSX.Element} the family page
 */
export default function FamilyPage() {
  const { t } = useTranslation(NAMESPACES.FAMILY);
  usePageTitle(t('title'));
  const { user } = useAuth();
  const { data: membership } = useMembership();
  const familyId = membership?.family.id;
  const members = useFamilyMembers(familyId);
  const queryClient = useQueryClient();

  const isAdmin = membership?.role === MEMBER_ROLES.ADMIN;

  const memberAction = useMutation({
    mutationFn: ({ action, member }) => ACTION_CALLS[action](member),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.membership(user.id) }),
        queryClient.invalidateQueries({ queryKey: QUERY_KEYS.familyMembers(familyId) }),
      ]),
  });

  if (members.error) throw members.error;

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t('title')}</h1>
      <p className={styles.familyName}>{membership?.family.name}</p>

      <p className={styles.status} role="status">
        {memberAction.isSuccess &&
          t(`${memberAction.variables.action}.done`, {
            name: memberAction.variables.member.displayName,
          })}
      </p>
      <FormAlert>
        {memberAction.error && t(`common:${familyErrorKey(memberAction.error)}`)}
      </FormAlert>

      {isAdmin && (
        <Link className={styles.link} to={ROUTES.FAMILY_INVITE}>
          {t('invite.open')}
        </Link>
      )}

      <section className={styles.section} aria-labelledby="family-members">
        <h2 className={styles.sectionTitle} id="family-members">
          {t('members.title')}
        </h2>
        {members.isPending ? (
          <LoadingScreen />
        ) : (
          <ul className={styles.list} aria-labelledby="family-members">
            {members.data.map((member) => (
              <MemberItem
                key={member.id}
                member={member}
                isMe={member.userId === user.id}
                canManage={isAdmin}
                isBusy={memberAction.isPending}
                onAction={(action, target) => memberAction.mutate({ action, member: target })}
              />
            ))}
          </ul>
        )}
        {isAdmin && <p className={styles.muted}>{t('handOver.hint')}</p>}
        {isAdmin && <p className={styles.muted}>{t('deactivate.hint')}</p>}
      </section>
    </main>
  );
}
// Throwaway test of #92.
