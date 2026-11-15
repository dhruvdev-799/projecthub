import { formatDate, getDueDateState } from './dueDate';

const now = new Date(2026, 10, 15, 14, 30); // 15 Nov 2026, local time

describe('getDueDateState', () => {
  it('classifies overdue, today, soon and upcoming dates', () => {
    expect(
      getDueDateState(new Date(2026, 10, 14).toISOString(), false, now)
    ).toBe('overdue');
    expect(
      getDueDateState(new Date(2026, 10, 15).toISOString(), false, now)
    ).toBe('today');
    expect(
      getDueDateState(new Date(2026, 10, 17).toISOString(), false, now)
    ).toBe('soon');
    expect(
      getDueDateState(new Date(2026, 10, 30).toISOString(), false, now)
    ).toBe('upcoming');
  });

  it('has no state for completed issues or missing / invalid dates', () => {
    expect(
      getDueDateState(new Date(2026, 0, 1).toISOString(), true, now)
    ).toBeNull();
    expect(getDueDateState(undefined, false, now)).toBeNull();
    expect(getDueDateState('not a date', false, now)).toBeNull();
  });
});

describe('formatDate', () => {
  it('uses the app date format', () => {
    expect(formatDate(new Date(2026, 10, 5))).toBe('5 Nov 2026');
  });
});
