/** Inclusive range accepted for issue due dates. */
export const DUE_DATE_MIN = new Date('2000-01-01T00:00:00.000Z');
export const DUE_DATE_MAX = new Date('2100-12-31T23:59:59.999Z');

export const DUE_DATE_ERROR =
  'Due date must be a valid date between the years 2000 and 2100';

/** True if `value` is a parseable date string within the accepted range. */
export const isValidDueDate = (value: string) => {
  if (value.trim() === '') return false;
  const date = new Date(value);
  const time = date.getTime();
  return (
    !Number.isNaN(time) &&
    time >= DUE_DATE_MIN.getTime() &&
    time <= DUE_DATE_MAX.getTime()
  );
};

/**
 * Converts a validated request value into what is stored: a Date, or
 * undefined for "no due date" (null / undefined).
 */
export const toDueDate = (value: string | null | undefined) => {
  if (!value) return undefined;
  return new Date(value);
};
