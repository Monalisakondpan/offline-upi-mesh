import { formatINR, initials } from './format'

it('formats rupees with Indian digit grouping', () => {
  expect(formatINR(1234.5)).toBe('₹1,234.50')
  expect(formatINR(100000)).toBe('₹1,00,000.00')
})

it('builds initials from a name or username', () => {
  expect(initials('alice')).toBe('A')
  expect(initials('Alice Sharma')).toBe('AS')
})
