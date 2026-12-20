import { dayLabel, formatDuration, formatINR, initials } from './format'

it('formats rupees with Indian digit grouping', () => {
  expect(formatINR(1234.5)).toBe('₹1,234.50')
  expect(formatINR(100000)).toBe('₹1,00,000.00')
})

it('builds initials from a name or username', () => {
  expect(initials('alice')).toBe('A')
  expect(initials('Alice Sharma')).toBe('AS')
})

it('labels days for grouping', () => {
  const now = new Date(2026, 11, 20, 15, 0)
  expect(dayLabel(new Date(2026, 11, 20, 0, 5).toISOString(), now)).toBe('Today')
  expect(dayLabel(new Date(2026, 11, 19, 23, 59).toISOString(), now)).toBe('Yesterday')
  expect(dayLabel(new Date(2026, 11, 1, 12).toISOString(), now)).toMatch(/1 Dec,? 2026/)
})

it('formats durations from milliseconds to hours', () => {
  const t = '2026-12-19T10:00:00Z'
  expect(formatDuration(t, '2026-12-19T10:00:00.340Z')).toBe('340 ms')
  expect(formatDuration(t, '2026-12-19T10:00:02.400Z')).toBe('2.4 s')
  expect(formatDuration(t, '2026-12-19T10:03:05Z')).toBe('3 min 5 s')
  expect(formatDuration(t, '2026-12-19T12:04:00Z')).toBe('2 h 4 min')
})
