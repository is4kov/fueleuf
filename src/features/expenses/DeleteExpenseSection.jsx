import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import Button from '../../components/button/Button.jsx';
import { NAMESPACES } from '../../constants/i18n.js';
import styles from './ExpensePages.module.css';

/**
 * Deletes an expense after a confirmation in place. The delete is soft: the entry is hidden but
 * stays in the database.
 * @param {object} props
 * @param {boolean} props.isBusy - a change is being saved
 * @param {() => void} props.onDelete - called once the user confirms
 * @returns {JSX.Element} the section
 */
export default function DeleteExpenseSection({ isBusy, onDelete }) {
  const { t } = useTranslation(NAMESPACES.EXPENSES);
  const [isAsking, setIsAsking] = useState(false);
  const questionRef = useRef(null);

  useEffect(() => {
    if (isAsking) questionRef.current?.focus();
  }, [isAsking]);

  return (
    <section className={styles.section} aria-labelledby="expense-delete">
      <h2 className={styles.sectionTitle} id="expense-delete">
        {t('delete.title')}
      </h2>
      {isAsking ? (
        <>
          <p ref={questionRef} tabIndex={-1}>
            {t('delete.question')}
          </p>
          <div className={styles.actions}>
            <Button disabled={isBusy} onClick={onDelete}>
              {t('delete.confirm')}
            </Button>
            <Button variant="secondary" disabled={isBusy} onClick={() => setIsAsking(false)}>
              {t('common:actions.cancel')}
            </Button>
          </div>
        </>
      ) : (
        <div className={styles.actions}>
          <Button variant="secondary" disabled={isBusy} onClick={() => setIsAsking(true)}>
            {t('delete.action')}
          </Button>
        </div>
      )}
    </section>
  );
}
