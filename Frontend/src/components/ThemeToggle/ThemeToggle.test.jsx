import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import { ThemeProvider } from '../../contexts/ThemeContext';
import ThemeToggle from './ThemeToggle';

describe('ThemeContext & ThemeToggle', () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.style.colorScheme = '';
  });

  it('defaults to light mode and toggles to night (dark) mode with persistence', () => {
    render(
      <ThemeProvider>
        <ThemeToggle variant="pill" />
      </ThemeProvider>,
    );

    const button = screen.getByRole('button', { name: /Switch to night mode/i });
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(button).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByText('Night')).toBeInTheDocument();

    fireEvent.click(button);

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
    expect(window.localStorage.getItem('theme')).toBe('dark');
    expect(
      screen.getByRole('button', { name: /Switch to light mode/i }),
    ).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Light')).toBeInTheDocument();
  });

  it('restores saved dark theme from localStorage on mount', () => {
    window.localStorage.setItem('theme', 'dark');

    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    );

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(
      screen.getByRole('button', { name: /Switch to light mode/i }),
    ).toBeInTheDocument();
  });
});
