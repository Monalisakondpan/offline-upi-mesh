import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ThemeToggle } from '../components/ui/ThemeToggle'
import { useTheme } from './theme'

it('switches between dark and light and remembers the choice', async () => {
  useTheme.setState({ theme: 'dark' })
  render(<ThemeToggle />)
  await userEvent.click(screen.getByRole('button', { name: 'Switch to light theme' }))
  expect(document.documentElement.dataset.theme).toBe('light')
  expect(JSON.parse(localStorage.getItem('upimesh-theme')!).state.theme).toBe('light')
  await userEvent.click(screen.getByRole('button', { name: 'Switch to dark theme' }))
  expect(document.documentElement.dataset.theme).toBe('dark')
})
