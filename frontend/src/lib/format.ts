const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 })

/** 1234.5 -> "₹1,234.50" (Indian digit grouping: ₹1,00,000.00). */
export function formatINR(amount: number): string {
  return inr.format(amount)
}

export function initials(name: string): string {
  return name.split(/[\s@._-]+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join('')
}
