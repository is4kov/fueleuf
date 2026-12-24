/** TanStack Query keys. Each takes the ids it depends on, so different users never share a cache entry. */
export const QUERY_KEYS = Object.freeze({
  /** Whether this phone has push notifications on (#55). Per phone; cleared on sign-out. */
  pushSubscription: () => ['pushSubscription'],
  /** The signed-in user's active membership with its family. */
  membership: (userId) => ['membership', userId],
  /** Active members of a family; also the root of every member query of the family. */
  familyMembers: (familyId) => ['familyMembers', familyId],
  /** Every member of a family, former ones included, for "added by" names. */
  memberDirectory: (familyId) => ['familyMembers', familyId, 'all'],
  /** Invite links of a family that still work. */
  activeInvites: (familyId) => ['activeInvites', familyId],
  /** The family and status behind an invite token. */
  invite: (token) => ['invite', token],
  /** Every fuel the app knows. */
  fuelTypes: () => ['fuelTypes'],
  /** Cars of a family, archived ones included. */
  vehicles: (familyId) => ['vehicles', familyId],
  /** Expense category keys. */
  expenseCategories: () => ['expenseCategories'],
  /** Root of every expense query of a family: invalidate it after an expense changes. */
  expenses: (familyId) => ['expenses', familyId],
  /** One expense. */
  expense: (familyId, expenseId) => ['expenses', familyId, 'one', expenseId],
  /** The photos of one expense, with links that show them. */
  expensePhotos: (familyId, expenseId) => ['expenses', familyId, 'photos', expenseId],
  /** The odometer entries of a car just before and after a date, leaving one expense out. */
  odometerNeighbors: (familyId, vehicleId, date, excludeId) => [
    'expenses',
    familyId,
    'odometerNeighbors',
    vehicleId,
    date,
    excludeId ?? null,
  ],
  /** Pages of the Expenses tab list for a car (or all cars) and days. */
  expenseHistory: (familyId, filters) => ['expenses', familyId, 'history', filters],
  /** Spending per car, year and category for a car (or all cars) and days. */
  expenseTotals: (familyId, filters) => ['expenses', familyId, 'totals', filters],
  /** The latest expense of each category of a car. */
  latestExpenses: (familyId, vehicleId) => ['expenses', familyId, 'latest', vehicleId],
  /** The fill-ups of a car, for its fuel consumption. */
  fuelFills: (familyId, vehicleId) => ['expenses', familyId, 'fuelFills', vehicleId],
  /** Open reminders of a family: under the expenses root, because every expense change can affect them. */
  openReminders: (familyId) => ['expenses', familyId, 'reminders'],
  /** How early a family's reminders show. */
  reminderSettings: (familyId) => ['reminderSettings', familyId],
});
