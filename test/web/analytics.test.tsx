import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { Analytics } from '@/components/site/Analytics';

describe('Analytics consent', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });
  it('renders nothing when analytics is not configured', () => {
    const { container } = render(<Analytics src="" domain="" privacyHref="/privacy" />);
    expect(container.innerHTML).toBe('');
  });
  it('asks first and loads nothing until the visitor allows it', async () => {
    render(<Analytics src="https://analytics.example/script.js" domain="cerfern.com" privacyHref="/privacy" />);
    expect(screen.getByRole('region', { name: 'Analytics preferences' })).toBeTruthy();
    expect(document.querySelector('script[src="https://analytics.example/script.js"]')).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Allow' }));
    expect(window.localStorage.getItem('cf-analytics-consent')).toBe('granted');
    expect(screen.queryByRole('region', { name: 'Analytics preferences' })).toBeNull();
  });
  it('remembers a refusal', async () => {
    render(<Analytics src="https://analytics.example/script.js" domain="cerfern.com" privacyHref={null} />);
    await userEvent.click(screen.getByRole('button', { name: 'No thanks' }));
    expect(window.localStorage.getItem('cf-analytics-consent')).toBe('denied');
    expect(screen.queryByRole('region')).toBeNull();
  });
});
