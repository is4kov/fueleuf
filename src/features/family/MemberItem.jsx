import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import Button from '../../components/button/Button.jsx';
import { MEMBER_ROLES } from '../../constants/family.js';
import { NAMESPACES } from '../../constants/i18n.js';
import styles from './FamilyPage.module.css';

/**
 * One member in the family list. For the admin, other members with an account get a
 * "make admin" action that asks for confirmation in place before handing the role over.
 * @param {object} props
 * @param {import('../../lib/family/familyApi.js').FamilyMember} props.member - the member
 * @param {boolean} props.isMe - this is the signed-in user
 * @param {boolean} props.canHandOver - the signed-in user is the admin
 * @param {boolean} props.isBusy - a handover is being saved
 * @param {(member: import('../../lib/family/familyApi.js').FamilyMember) => void} props.onHandOver - confirmed handover
 * @returns {JSX.Element} the list item
 */
export default function MemberItem({ member, isMe, canHandOver, isBusy, onHandOver }) {
  const { t } = useTranslation(NAMESPACES.FAMILY);
  const [isConfirming, setIsConfirming] = useState(false);
  const questionRef = useRef(null);
  const isAdmin = member.role === MEMBER_ROLES.ADMIN;
  const showHandOver = canHandOver && !isAdmin && member.userId !== null;

  useEffect(() => {
    if (isConfirming) questionRef.current?.focus();
  }, [isConfirming]);

  return (
    <li className={styles.member}>
      <div className={styles.memberRow}>
        <span className={styles.memberName}>
          {member.displayName}
          {isMe && <span className={styles.me}> {t('members.me')}</span>}
        </span>
        {isAdmin && <span className={styles.role}>{t('members.admin')}</span>}
        {showHandOver && !isConfirming && (
          <Button variant="secondary" disabled={isBusy} onClick={() => setIsConfirming(true)}>
            {t('handOver.action')}
          </Button>
        )}
      </div>
      {showHandOver && isConfirming && (
        <div className={styles.confirm}>
          <p ref={questionRef} tabIndex={-1}>
            {t('handOver.question', { name: member.displayName })}
          </p>
          <div className={styles.confirmActions}>
            <Button disabled={isBusy} onClick={() => onHandOver(member)}>
              {t('handOver.confirm')}
            </Button>
            <Button variant="secondary" disabled={isBusy} onClick={() => setIsConfirming(false)}>
              {t('common:actions.cancel')}
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
