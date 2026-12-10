import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import LoadingScreen from '../../components/feedback/LoadingScreen.jsx';
import FormAlert from '../../components/form/FormAlert.jsx';
import { MEMBER_ROLES } from '../../constants/family.js';
import { NAMESPACES } from '../../constants/i18n.js';
import { QUERY_KEYS } from '../../constants/queryKeys.js';
import { useAuth } from '../../lib/auth/useAuth.js';
import { transferAdmin } from '../../lib/family/familyApi.js';
import { familyErrorKey } from '../../lib/family/familyErrorKey.js';
import { useFamilyMembers } from '../../lib/family/useFamilyMembers.js';
import { useMembership } from '../../lib/family/useMembership.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import styles from './FamilyPage.module.css';
import MemberItem from './MemberItem.jsx';

/**
 * The family's members and who the admin is. The admin can hand the admin role to another member;
 * inviting (#8) and deactivating members come later.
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

  const handOver = useMutation({
    mutationFn: (member) => transferAdmin(member.id),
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
        {handOver.isSuccess && t('handOver.done', { name: handOver.variables.displayName })}
      </p>
      <FormAlert>{handOver.error && t(`common:${familyErrorKey(handOver.error)}`)}</FormAlert>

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
                canHandOver={membership?.role === MEMBER_ROLES.ADMIN}
                isBusy={handOver.isPending}
                onHandOver={(target) => handOver.mutate(target)}
              />
            ))}
          </ul>
        )}
        {membership?.role === MEMBER_ROLES.ADMIN && (
          <p className={styles.muted}>{t('handOver.hint')}</p>
        )}
      </section>
    </main>
  );
}
