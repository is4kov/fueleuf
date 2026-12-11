import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import Button from '../../components/button/Button.jsx';
import { MEMBER_ACTIONS, MEMBER_ROLES } from '../../constants/family.js';
import { NAMESPACES } from '../../constants/i18n.js';
import styles from './FamilyPage.module.css';

/**
 * One member in the family list. For the admin, other members get "make admin" (only with an
 * account) and "remove from family" actions; each asks for confirmation in place first.
 * @param {object} props
 * @param {import('../../lib/family/familyApi.js').FamilyMember} props.member - the member
 * @param {boolean} props.isMe - this is the signed-in user
 * @param {boolean} props.canManage - the signed-in user is the admin
 * @param {boolean} props.isBusy - an action is being saved
 * @param {(action: string, member: import('../../lib/family/familyApi.js').FamilyMember) => void} props.onAction
 *   - a confirmed `MEMBER_ACTIONS` action
 * @returns {JSX.Element} the list item
 */
export default function MemberItem({ member, isMe, canManage, isBusy, onAction }) {
  const { t } = useTranslation(NAMESPACES.FAMILY);
  const [asked, setAsked] = useState(null);
  const questionRef = useRef(null);
  const isAdmin = member.role === MEMBER_ROLES.ADMIN;
  const actions = [
    canManage && !isAdmin && member.userId !== null && MEMBER_ACTIONS.HAND_OVER,
    canManage && !isAdmin && MEMBER_ACTIONS.DEACTIVATE,
  ].filter(Boolean);
  // An action that no longer applies (e.g. the member just became the admin) closes its question.
  const confirming = actions.includes(asked) ? asked : null;

  useEffect(() => {
    if (confirming) questionRef.current?.focus();
  }, [confirming]);

  return (
    <li className={styles.member}>
      <div className={styles.memberRow}>
        <span className={styles.memberName}>
          {member.displayName}
          {isMe && <span className={styles.me}> {t('members.me')}</span>}
        </span>
        {isAdmin && <span className={styles.role}>{t('members.admin')}</span>}
        {!confirming &&
          actions.map((action) => (
            <Button
              key={action}
              variant="secondary"
              disabled={isBusy}
              onClick={() => setAsked(action)}
            >
              {t(`${action}.action`)}
            </Button>
          ))}
      </div>
      {confirming && (
        <div className={styles.confirm}>
          <p ref={questionRef} tabIndex={-1}>
            {t(`${confirming}.question`, { name: member.displayName })}
          </p>
          <div className={styles.confirmActions}>
            <Button disabled={isBusy} onClick={() => onAction(confirming, member)}>
              {t(`${confirming}.confirm`)}
            </Button>
            <Button variant="secondary" disabled={isBusy} onClick={() => setAsked(null)}>
              {t('common:actions.cancel')}
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
