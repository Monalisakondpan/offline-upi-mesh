/** The five simulated phones, where they sit in the drawing, and what to call them. */
export const DEVICES = [
  { id: 'phone-sender', label: 'Sender', x: 80, y: 190 },
  { id: 'phone-stranger1', label: 'Stranger 1', x: 215, y: 80 },
  { id: 'phone-stranger2', label: 'Stranger 2', x: 235, y: 270 },
  { id: 'phone-stranger3', label: 'Stranger 3', x: 365, y: 175 },
  { id: 'phone-bridge', label: 'Bridge (4G)', x: 495, y: 80 },
] as const

export const BANK = { x: 610, y: 215 }

export type DeviceId = (typeof DEVICES)[number]['id']

export function deviceLabel(id: string): string {
  return DEVICES.find((d) => d.id === id)?.label ?? id
}
