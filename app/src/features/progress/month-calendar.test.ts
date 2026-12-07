import { monthWeeks } from './month-calendar';

describe('monthWeeks', () => {
  it('covers December 2026 in Monday-first rows, filling with neighbouring days', () => {
    const weeks = monthWeeks('2026-12-07');
    expect(weeks.map((w) => w.weekStart)).toEqual(['2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28']);
    expect(weeks[0].days[0]).toEqual({ date: '2026-11-30', day: 30, inMonth: false });
    expect(weeks[0].days[1]).toEqual({ date: '2026-12-01', day: 1, inMonth: true });
    expect(weeks.at(-1)!.days.at(-1)).toEqual({ date: '2027-01-03', day: 3, inMonth: false });
  });

  it('starts on the 1st when the month begins on a Monday', () => {
    expect(monthWeeks('2026-06-15')[0].weekStart).toBe('2026-06-01');
  });
});
