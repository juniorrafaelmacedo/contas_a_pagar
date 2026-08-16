/**
 * Utility functions for calculating ISO week numbers, payment cycles and dates.
 */

export interface WeekPeriodInfo {
  weekNumber: number;
  year: number;
  startDate: Date; // Monday
  endDate: Date; // Sunday
  wednesdayDate: Date; // Approval day
  fridayDate: Date; // Payment day
  formattedRange: string; // e.g. "10/08/2026 a 16/08/2026"
  formattedShortRange: string; // e.g. "10/08 a 16/08"
  mondayFormatted: string; // e.g. "10/08/2026"
  tuesdayFormatted: string; // e.g. "11/08/2026"
  wednesdayFormatted: string; // e.g. "12/08/2026"
  thursdayFormatted: string; // e.g. "13/08/2026"
  fridayFormatted: string; // e.g. "14/08/2026"
  saturdayFormatted: string; // e.g. "15/08/2026"
  sundayFormatted: string; // e.g. "16/08/2026"
  isCurrentWeek: boolean;
}

/**
 * Calculates ISO-8601 week number and year for a given date.
 */
export function getISOWeekNumber(date: Date = new Date()): { weekNumber: number; year: number } {
  const target = new Date(date.valueOf());
  const dayNr = (date.getDay() + 6) % 7; // Monday = 0, Sunday = 6
  target.setDate(target.getDate() - dayNr + 3); // Thursday of current week
  const firstThursday = target.valueOf();
  target.setMonth(0, 1);
  if (target.getDay() !== 4) {
    target.setMonth(0, 1 + ((4 - target.getDay() + 7) % 7));
  }
  const weekNumber = 1 + Math.ceil((firstThursday - target.valueOf()) / 604800000);
  const year = new Date(firstThursday).getFullYear();
  return { weekNumber, year };
}

/**
 * Given a year and week number, calculates the full period (Monday to Sunday) and key dates.
 */
export function getWeekPeriodInfo(weekNumber: number, year: number = new Date().getFullYear()): WeekPeriodInfo {
  // Simple algorithm to find the Monday of the ISO week
  const simple = new Date(year, 0, 1 + (weekNumber - 1) * 7);
  const dayOfWeek = simple.getDay();
  const ISOweekStart = new Date(simple);
  if (dayOfWeek <= 4) {
    ISOweekStart.setDate(simple.getDate() - simple.getDay() + 1);
  } else {
    ISOweekStart.setDate(simple.getDate() + 8 - simple.getDay());
  }

  const startDate = new Date(ISOweekStart); // Monday
  const tuesdayDate = new Date(startDate);
  tuesdayDate.setDate(startDate.getDate() + 1); // Tuesday
  const wednesdayDate = new Date(startDate);
  wednesdayDate.setDate(startDate.getDate() + 2); // Wednesday
  const thursdayDate = new Date(startDate);
  thursdayDate.setDate(startDate.getDate() + 3); // Thursday
  const fridayDate = new Date(startDate);
  fridayDate.setDate(startDate.getDate() + 4); // Friday
  const saturdayDate = new Date(startDate);
  saturdayDate.setDate(startDate.getDate() + 5); // Saturday
  const endDate = new Date(startDate);
  endDate.setDate(startDate.getDate() + 6); // Sunday

  const formatDate = (d: Date, withYear: boolean = true) => {
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    return withYear ? `${day}/${month}/${d.getFullYear()}` : `${day}/${month}`;
  };

  const now = new Date();
  const currentISO = getISOWeekNumber(now);
  const isCurrentWeek = currentISO.weekNumber === weekNumber && currentISO.year === year;

  return {
    weekNumber,
    year,
    startDate,
    endDate,
    wednesdayDate,
    fridayDate,
    formattedRange: `${formatDate(startDate)} a ${formatDate(endDate)}`,
    formattedShortRange: `${formatDate(startDate, false)} a ${formatDate(endDate, false)}`,
    mondayFormatted: formatDate(startDate),
    tuesdayFormatted: formatDate(tuesdayDate),
    wednesdayFormatted: formatDate(wednesdayDate),
    thursdayFormatted: formatDate(thursdayDate),
    fridayFormatted: formatDate(fridayDate),
    saturdayFormatted: formatDate(saturdayDate),
    sundayFormatted: formatDate(endDate),
    isCurrentWeek,
  };
}

import { DayOfWeekKey } from '../types';

/**
 * Parses various date formats (YYYY-MM-DD, DD/MM/YYYY) into a reliable local Date object without timezone shift.
 */
export function parseDateString(dateStr: string): Date | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();

  // YYYY-MM-DD format (HTML date picker)
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [yearStr, monthStr, dayStr] = trimmed.split('-');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10) - 1;
    const day = parseInt(dayStr, 10);
    return new Date(year, month, day, 12, 0, 0);
  }

  // DD/MM/YYYY format
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(trimmed)) {
    const [dayStr, monthStr, yearStr] = trimmed.split('/');
    const year = parseInt(yearStr, 10);
    const month = parseInt(monthStr, 10) - 1;
    const day = parseInt(dayStr, 10);
    return new Date(year, month, day, 12, 0, 0);
  }

  const parsed = new Date(trimmed);
  return isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Given a date string or Date object, returns its ISO week number and year.
 */
export function getISOWeekFromDate(dateInput: string | Date): { weekNumber: number; year: number } | null {
  const dateObj = typeof dateInput === 'string' ? parseDateString(dateInput) : dateInput;
  if (!dateObj || isNaN(dateObj.getTime())) return null;
  return getISOWeekNumber(dateObj);
}

/**
 * Returns the DayOfWeekKey ('seg' | 'ter' | 'qua' | 'qui' | 'sex' | 'sab' | 'dom') for a date string or Date.
 */
export function getDayOfWeekKeyFromDate(dateInput: string | Date): DayOfWeekKey {
  const dateObj = typeof dateInput === 'string' ? parseDateString(dateInput) : dateInput;
  if (!dateObj || isNaN(dateObj.getTime())) return 'seg';
  const dayIndex = dateObj.getDay(); // 0 = Sun, 1 = Mon...
  const map: Record<number, DayOfWeekKey> = {
    0: 'dom',
    1: 'seg',
    2: 'ter',
    3: 'qua',
    4: 'qui',
    5: 'sex',
    6: 'sab',
  };
  return map[dayIndex] || 'seg';
}

/**
 * Formats a Date object or string to pt-BR date (DD/MM/YYYY).
 */
export function formatDateToBR(dateInput: string | Date): string {
  const dateObj = typeof dateInput === 'string' ? parseDateString(dateInput) : dateInput;
  if (!dateObj || isNaN(dateObj.getTime())) return typeof dateInput === 'string' ? dateInput : '';
  const day = String(dateObj.getDate()).padStart(2, '0');
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const year = dateObj.getFullYear();
  return `${day}/${month}/${year}`;
}

/**
 * Formats a number to Brazilian Real (R$ 1.900,00).
 */
export function formatBRLCurrency(val: number | string): string {
  const numeric = typeof val === 'string' ? parseFloat(val.replace(',', '.')) || 0 : Number(val) || 0;
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numeric);
}

/**
 * Checks if a given date string or Date belongs to a specific week and year.
 */
export function isDateInWeek(dateInput: string | Date, weekNumber: number, year: number): boolean {
  const week = getISOWeekFromDate(dateInput);
  if (!week) return false;
  return week.weekNumber === weekNumber && week.year === year;
}

/**
 * Returns a list of all 52/53 weeks for a given year.
 */
export function getAllWeeksOfYear(year: number = 2026): WeekPeriodInfo[] {
  const weeks: WeekPeriodInfo[] = [];
  for (let w = 1; w <= 52; w++) {
    weeks.push(getWeekPeriodInfo(w, year));
  }
  return weeks;
}


