import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { NAMESPACES } from '../../constants/i18n.js';
import { formatDate } from '../../lib/format/formatDate.js';
import { formatKm } from '../../lib/format/formatKm.js';
import Button from '../button/Button.jsx';
import styles from './ReminderList.module.css';

/**
 * One reminder: what it is about, when it is due, and a dismiss action that asks first, because it
 * counts for the whole family.
 * @param {object} props
 * @param {import('../../lib/reminders/dueReminders.js').DueReminder} props.reminder - the reminder
 * @param {boolean} props.showCar - name the car
 * @param {boolean} props.isBusy - a reminder is being dismissed
 * @param {() => void} props.onAsk - called when the question opens: an earlier "dismissed" message is old news
 * @param {() => void} props.onDismiss - called once the user confirms
 * @returns {JSX.Element} the list item
 */
export default function ReminderItem({ reminder, showCar, isBusy, onAsk, onDismiss }) {
  const { t, i18n } = useTranslation(NAMESPACES.REMINDERS);
  const language = i18n.resolvedLanguage;
  const [isAsking, setIsAsking] = useState(false);
  const questionRef = useRef(null);
  const dismissRef = useRef(null);
  const hasAsked = useRef(false);

  // The question takes the focus; after Cancel it goes back to the Dismiss button.
  useEffect(() => {
    if (isAsking) {
      hasAsked.current = true;
      questionRef.current?.focus();
    } else if (hasAsked.current) {
      dismissRef.current?.focus();
    }
  }, [isAsking]);

  const { dueDate, dueKm, kmLeft, isOverdue } = reminder;
  const category = t(`common:expenseCategories.${reminder.categoryKey}`);
  const name = showCar ? t('list.item', { car: reminder.vehicleName, category }) : category;

  return (
    <li className={styles.item}>
      <p className={styles.name}>
        {name}{' '}
        <span className={isOverdue ? styles.overdue : styles.soon}>
          {t(isOverdue ? 'list.overdue' : 'list.soon')}
        </span>
      </p>
      <div className={styles.facts}>
        {dueDate !== null && (
          <span>{t('list.dueDate', { date: formatDate(dueDate, language) })}</span>
        )}
        {dueKm !== null && (
          <span>
            {kmLeft < 0
              ? t('list.dueKmPassed', {
                  km: formatKm(dueKm, language),
                  over: formatKm(-kmLeft, language),
                })
              : t('list.dueKm', {
                  km: formatKm(dueKm, language),
                  left: formatKm(kmLeft, language),
                })}
          </span>
        )}
      </div>
      {isAsking ? (
        <>
          <p ref={questionRef} tabIndex={-1}>
            {t('dismiss.question')}
          </p>
          <div className={styles.actions}>
            <Button disabled={isBusy} onClick={onDismiss}>
              {t('dismiss.confirm')}
            </Button>
            <Button variant="secondary" disabled={isBusy} onClick={() => setIsAsking(false)}>
              {t('common:actions.cancel')}
            </Button>
          </div>
        </>
      ) : (
        <div className={styles.actions}>
          <Button
            ref={dismissRef}
            variant="secondary"
            aria-label={t('dismiss.label', { name })}
            disabled={isBusy}
            onClick={() => {
              onAsk();
              setIsAsking(true);
            }}
          >
            {t('dismiss.action')}
          </Button>
        </div>
      )}
    </li>
  );
}
