import { Camera, ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { generatePath, Link } from 'react-router';

import {
  DEFAULT_FUEL_UNIT,
  EXPENSE_CATEGORY_KEYS,
  FUEL_TYPE_KEYS,
} from '../../constants/expenses.js';
import { NAMESPACES } from '../../constants/i18n.js';
import { ROUTES } from '../../constants/routes.js';
import { fuelValueMinor, paidPerUnitMinor } from '../../lib/expenses/fuelPrice.js';
import { formatDate } from '../../lib/format/formatDate.js';
import { formatDateTime } from '../../lib/format/formatDateTime.js';
import { formatKm } from '../../lib/format/formatKm.js';
import { formatMoney } from '../../lib/format/formatMoney.js';
import { useCanChangeExpense } from '../../lib/expenses/useCanChangeExpense.js';
import ExpenseLocation from './ExpenseLocation.jsx';
import ExpensePhotoGallery from './ExpensePhotoGallery.jsx';
import styles from './ExpenseItem.module.css';

/**
 * One entry of a list of expenses (Expenses tab, home screen): date, category, car, money paid (a free mark for a free entry; bonuses,
 * if used) and driver. Tapping it opens the rest
 * in place: fuel details, odometer, description, location, photos, who added it and who last edited it, and
 * an edit link when the user may still change it (#39). Photos load only once the entry is opened.
 * @param {object} props
 * @param {string} props.familyId - the family
 * @param {import('../../lib/expenses/expenseApi.js').Expense} props.expense - the entry
 * @param {import('../../lib/vehicles/vehicleApi.js').Vehicle | undefined} props.vehicle - its car
 * @param {Map<string, import('../../lib/family/familyApi.js').MemberName>} props.members - names by
 *   account id, former members included
 * @param {Map<string, string>} props.fuelUnits - unit key by fuel key
 * @param {string} props.returnTo - path of this page with its filters, where editing comes back to
 * @returns {JSX.Element} the list item
 */
export default function ExpenseItem({ familyId, expense, vehicle, members, fuelUnits, returnTo }) {
  const { t, i18n } = useTranslation(NAMESPACES.EXPENSES);
  const [isOpen, setIsOpen] = useState(false);
  const canChange = useCanChangeExpense();
  const language = i18n.resolvedLanguage;
  const money = (amountMinor) => formatMoney(amountMinor, expense.currency, language);
  /** A value as shown, with "≈" in front when it is a rough number. */
  const rough = (text, isApprox) => (isApprox ? t('common:approx', { value: text }) : text);
  const memberName = (userId) => {
    const member = userId ? members.get(userId) : undefined;
    if (!member) return t('history.item.unknownMember');
    return member.isActive
      ? member.displayName
      : t('history.item.formerMember', { name: member.displayName });
  };
  const isFuel = expense.categoryKey === EXPENSE_CATEGORY_KEYS.FUEL;
  const unit = t(`common:fuelUnits.${fuelUnits.get(expense.fuelType) ?? DEFAULT_FUEL_UNIT}`);
  const hasBonus = expense.bonusMinor !== null && expense.bonusMinor !== undefined;
  // The fuel's price counts the bonuses too, so a fill-up paid with bonuses is not "cheaper".
  const paidMinor = paidPerUnitMinor(
    fuelValueMinor(expense.amountMinor, expense.bonusMinor),
    expense.quantity,
  );
  // The database stamps both times at once on insert, so they differ only after a change.
  const isEdited = expense.updatedAt !== expense.createdAt;

  const facts = [
    isFuel && [t('history.item.fuel'), t(`common:fuelTypes.${expense.fuelType}`)],
    hasBonus && [t('history.item.bonus'), money(expense.bonusMinor)],
    isFuel &&
      expense.quantity !== null && [
        t('history.item.quantity'),
        rough(
          `${new Intl.NumberFormat(language).format(expense.quantity)} ${unit}`,
          expense.quantityIsApprox,
        ),
      ],
    isFuel &&
      paidMinor !== null && [
        t('history.item.paidPerUnit', { unit }),
        rough(money(paidMinor), expense.quantityIsApprox),
      ],
    isFuel &&
      expense.pricePerUnitMinor !== null && [
        t('history.item.pumpPrice', { unit }),
        money(expense.pricePerUnitMinor),
      ],
    isFuel && [
      t(
        expense.fuelType === FUEL_TYPE_KEYS.ELECTRIC
          ? 'history.item.fullCharge'
          : 'history.item.fullTank',
      ),
      t(expense.isFullTank ? 'history.item.yes' : 'history.item.no'),
    ],
    expense.odometerKm !== null && [
      t('history.item.odometer'),
      rough(formatKm(expense.odometerKm, language), expense.odometerIsApprox),
    ],
    expense.description && [t('history.item.description'), expense.description],
    expense.latitude !== null &&
      expense.latitude !== undefined && [
        t('location.legend'),
        <ExpenseLocation
          key="location"
          point={{ latitude: expense.latitude, longitude: expense.longitude }}
        />,
      ],
  ].filter(Boolean);

  return (
    <li className={styles.item}>
      <details onToggle={(event) => setIsOpen(event.currentTarget.open)}>
        <summary className={styles.itemSummary}>
          <span className={styles.itemTitle}>
            {t(`common:expenseCategories.${expense.categoryKey}`)}
            <span className={styles.amount}>
              {expense.isFree ? t('history.item.free') : money(expense.amountMinor)}
            </span>
            <ChevronDown className={styles.chevron} aria-hidden="true" size={20} />
          </span>
          <span className={styles.itemFacts}>
            {hasBonus && (
              <span>{t('history.item.bonusLine', { amount: money(expense.bonusMinor) })}</span>
            )}
            <span>{formatDate(expense.expenseDate, language)}</span>
            <span>{vehicle?.name}</span>
            {expense.photoCount > 0 && (
              <span className={styles.photoCount}>
                <Camera aria-hidden="true" size={16} />
                {t('history.item.hasPhotos', { count: expense.photoCount })}
              </span>
            )}
            <span>
              {t('history.item.driver', {
                name: expense.isDriverActive
                  ? expense.driverName
                  : t('history.item.formerMember', { name: expense.driverName }),
              })}
            </span>
          </span>
        </summary>
        <div className={styles.itemDetails}>
          {facts.length > 0 && (
            <dl className={styles.facts}>
              {facts.map(([label, value]) => (
                <div key={label} className={styles.fact}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {isOpen && expense.photoCount > 0 && (
            <section className={styles.photos} aria-label={t('history.item.photos')}>
              <ExpensePhotoGallery familyId={familyId} expenseId={expense.id} />
            </section>
          )}
          <p className={styles.muted}>
            {t('history.item.addedBy', {
              name: memberName(expense.createdBy),
              date: formatDateTime(expense.createdAt, language),
            })}
            {isEdited && (
              <>
                <br />
                {t('history.item.editedBy', {
                  name: memberName(expense.updatedBy),
                  date: formatDateTime(expense.updatedAt, language),
                })}
              </>
            )}
          </p>
          {canChange(expense) && (
            <Link
              className={styles.secondaryLink}
              to={generatePath(ROUTES.EXPENSE_EDIT, { expenseId: expense.id })}
              state={{ returnTo }}
            >
              {t('history.item.edit')}
            </Link>
          )}
        </div>
      </details>
    </li>
  );
}
