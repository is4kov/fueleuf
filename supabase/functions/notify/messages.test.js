import { describe, expect, it } from 'vitest';

import { DEFAULT_CURRENCY } from '../../../src/constants/expenses.js';
import { DEFAULT_LANGUAGE } from '../../../src/constants/i18n.js';
import { formatMoney } from '../../../src/lib/format/formatMoney.js';
import enCommon from '../../../src/locales/en-US/common.json';
import enNotifications from '../../../src/locales/en-US/notifications.json';
import ukCommon from '../../../src/locales/uk-UA/common.json';
import ukNotifications from '../../../src/locales/uk-UA/notifications.json';
import { tt } from '../../../src/test/i18n.js';
import { expensesLink, interpolate, newExpenseMessage, pickLanguage } from './messages.js';

const TEXTS = {
  'uk-UA': { common: ukCommon, notifications: ukNotifications },
  'en-US': { common: enCommon, notifications: enNotifications },
};

/** A row of claim_new_expense_notification() with made-up values. */
const row = (overrides = {}) => ({
  endpoint: 'https://push.example.com/a',
  language: 'en-US',
  vehicle_id: 'car-a',
  vehicle_name: 'car-a-name',
  author_name: 'member-a',
  category_key: 'fuel',
  amount_minor: 125_050,
  bonus_minor: null,
  is_free: false,
  currency: DEFAULT_CURRENCY,
  ...overrides,
});

describe('interpolate', () => {
  it('fills placeholders and leaves unknown ones', () => {
    expect(interpolate('{{a}}-{{ b }}-{{c}}', { a: '1', b: '2' })).toBe('1-2-{{c}}');
  });
});

describe('pickLanguage', () => {
  it('keeps a supported language, otherwise uses the default', () => {
    expect(pickLanguage('en-US', TEXTS)).toBe('en-US');
    expect(pickLanguage('xx-XX', TEXTS)).toBe(DEFAULT_LANGUAGE);
  });
});

describe('newExpenseMessage', () => {
  it('puts a name that looks like code into the text as it is', () => {
    const name = '<b>a</b> $& {{car}}';
    const { body } = newExpenseMessage(row({ author_name: name }), 'expense-a', TEXTS);
    expect(body).toContain(name);
  });

  it('names the car, the author, the category and the money, in the phone’s language', () => {
    const lng = 'en-US';
    const message = newExpenseMessage(row(), 'expense-a', TEXTS);
    expect(message).toEqual({
      title: tt('notifications:push.new_expense.title', { lng, car: 'car-a-name' }),
      body: tt('notifications:push.new_expense.body', {
        lng,
        person: 'member-a',
        category: tt('common:expenseCategories.fuel', { lng }),
        amount: formatMoney(125_050, DEFAULT_CURRENCY, lng),
      }),
      url: expensesLink('car-a'),
      tag: 'new_expense-expense-a',
      lang: lng,
    });
  });

  it('writes in the default language for a language the app does not have', () => {
    const message = newExpenseMessage(row({ language: 'xx-XX' }), 'expense-a', TEXTS);
    expect(message.lang).toBe(DEFAULT_LANGUAGE);
    expect(message.title).toBe(
      tt('notifications:push.new_expense.title', { lng: DEFAULT_LANGUAGE, car: 'car-a-name' }),
    );
  });

  it.each([
    ['free', { is_free: true, amount_minor: 0 }, 'notifications:push.free'],
    [
      'paid fully with bonuses',
      { amount_minor: 0, bonus_minor: 5_000 },
      'notifications:push.bonuses',
    ],
  ])('says when it was %s', (_case, overrides, key) => {
    const lng = 'en-US';
    const { body } = newExpenseMessage(row(overrides), 'expense-a', TEXTS);
    expect(body).toContain(tt(key, { lng }));
  });

  it('names an unknown author as a family member', () => {
    const lng = 'en-US';
    const { body } = newExpenseMessage(row({ author_name: null }), 'expense-a', TEXTS);
    expect(body).toContain(tt('notifications:push.someone', { lng }));
  });
});

describe('expensesLink', () => {
  it('opens the car’s expenses for all time', () => {
    expect(expensesLink('car-a')).toBe('#/expenses?car=car-a&period=all');
  });
});
