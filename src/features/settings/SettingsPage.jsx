import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

import Button from '../../components/button/Button.jsx';
import FormAlert from '../../components/form/FormAlert.jsx';
import LanguageSelect from '../../components/language/LanguageSelect.jsx';
import { MEMBER_ROLES } from '../../constants/family.js';
import { NAMESPACES } from '../../constants/i18n.js';
import { DISPLAY_NAME_MAX_LENGTH, FAMILY_NAME_MAX_LENGTH } from '../../constants/limits.js';
import { QUERY_KEYS } from '../../constants/queryKeys.js';
import { ROUTES } from '../../constants/routes.js';
import { useAuth } from '../../lib/auth/useAuth.js';
import { useSignOut } from '../../lib/auth/useSignOut.js';
import { renameFamily, updateDisplayName } from '../../lib/family/familyApi.js';
import { displayNameField, familyNameField } from '../../lib/family/nameRules.js';
import { useMembership } from '../../lib/family/useMembership.js';
import { usePageTitle } from '../../lib/routing/usePageTitle.js';
import EditableName from './EditableName.jsx';
import NotificationSettings from './NotificationSettings.jsx';
import ReminderSettings from './ReminderSettings.jsx';
import styles from './SettingsPage.module.css';

/**
 * Settings: the account (name, email), the family's name with a link to the family, how early
 * reminders show, notifications on this device, the language, and signing out on this device.
 * Everyone can change their own name; the admin also the family's.
 * @returns {JSX.Element} the settings page
 */
export default function SettingsPage() {
  const { t } = useTranslation(NAMESPACES.SETTINGS);
  usePageTitle(t('title'));
  const { user } = useAuth();
  const { data: membership } = useMembership();
  const signOut = useSignOut();
  const queryClient = useQueryClient();

  /**
   * Puts a saved name into the cached membership, which the header and this page show. A cache
   * emptied by signing out while the name was being saved stays empty.
   */
  const updateMembership = (change) =>
    queryClient.setQueryData(
      QUERY_KEYS.membership(user.id),
      (current) => current && change(current),
    );

  const saveDisplayName = async (name) => {
    const displayName = await updateDisplayName(membership.id, name);
    updateMembership((current) => ({ ...current, displayName }));
    // Member lists and expenses (driver, added by) show the name too.
    const familyId = membership.family.id;
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.familyMembers(familyId) });
    queryClient.invalidateQueries({ queryKey: QUERY_KEYS.expenses(familyId) });
  };

  const saveFamilyName = async (value) => {
    const name = await renameFamily(membership.family.id, value);
    updateMembership((current) => ({ ...current, family: { ...current.family, name } }));
  };

  return (
    <main className={styles.page}>
      <h1 className={styles.title}>{t('title')}</h1>

      <section className={styles.section} aria-labelledby="settings-account">
        <h2 className={styles.sectionTitle} id="settings-account">
          {t('account.title')}
        </h2>
        {membership && (
          <EditableName
            label={t('account.name')}
            value={membership.displayName}
            rules={displayNameField}
            maxLength={DISPLAY_NAME_MAX_LENGTH}
            autoComplete="given-name"
            onSave={saveDisplayName}
          />
        )}
        <dl className={styles.details}>
          <dt>{t('account.email')}</dt>
          <dd>{user?.email}</dd>
        </dl>
      </section>

      <section className={styles.section} aria-labelledby="settings-family">
        <h2 className={styles.sectionTitle} id="settings-family">
          {t('family.title')}
        </h2>
        {membership && (
          <EditableName
            label={t('family.name')}
            value={membership.family.name}
            rules={familyNameField}
            maxLength={FAMILY_NAME_MAX_LENGTH}
            canEdit={membership.role === MEMBER_ROLES.ADMIN}
            onSave={saveFamilyName}
          />
        )}
        <Link className={styles.link} to={ROUTES.FAMILY}>
          {t('family.open')}
        </Link>
      </section>

      {membership && <ReminderSettings membership={membership} />}

      <NotificationSettings />

      <section className={styles.section} aria-labelledby="settings-language">
        <h2 className={styles.sectionTitle} id="settings-language">
          {t('language.title')}
        </h2>
        <LanguageSelect />
      </section>

      <section className={styles.section} aria-labelledby="settings-sign-out">
        <h2 className={styles.sectionTitle} id="settings-sign-out">
          {t('signOut.title')}
        </h2>
        <p className={styles.muted}>{t('signOut.text')}</p>
        <FormAlert>{signOut.error && t('signOut.failed')}</FormAlert>
        <Button variant="secondary" disabled={signOut.isPending} onClick={() => signOut.mutate()}>
          {t('common:actions.signOut')}
        </Button>
      </section>
    </main>
  );
}
