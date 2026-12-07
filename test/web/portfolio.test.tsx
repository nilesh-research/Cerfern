import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectCard, ProjectSection, ReviewList, Stars, type ProjectView, type ReviewView } from '@/components/site/Portfolio';
import { avatarColor, flagEmoji, monthYear, projectHref, relativeDate, summarise } from '@/lib/portfolio';

const project: ProjectView = {
  id: 'p1',
  title: 'Lead management',
  from: 'February 2023',
  summary: 'A lead system.',
  tags: ['Marketing', 'SaaS', 'PHP', 'MySQL'],
  costRange: '$2,500–$5,000',
  duration: '1–3 months',
  images: [{ url: '/placeholders/project-1.svg', alt: 'Dashboard', decorative: false }],
  url: null,
  builtBy: 'Cerfern',
};
const review = (i: number, extra: Partial<ReviewView> = {}): ReviewView => ({
  id: `r${String(i)}`,
  name: `Client ${String(i)}`,
  country: 'United States',
  flag: '🇺🇸',
  avatar: null,
  avatarColor: '#1e3a8a',
  rating: 5,
  date: '2026-10-15',
  dateLabel: 'last month',
  dateFull: 'October 15, 2026',
  body: 'Great to work with.',
  priceRange: '$200–$400',
  duration: '9 days',
  projectTitle: '',
  ongoing: false,
  sourceLabel: 'Fiverr',
  sourceUrl: null,
  response: '',
  responseBy: 'Cerfern',
  ...extra,
});

describe('portfolio helpers', () => {
  it('formats dates and relative times in UTC', () => {
    expect(monthYear('2023-02-01')).toBe('February 2023');
    const now = new Date('2026-11-17T12:00:00Z');
    expect(relativeDate('2026-11-17', now)).toBe('today');
    expect(relativeDate('2026-11-14', now)).toBe('3 days ago');
    expect(relativeDate('2026-10-15', now)).toBe('last month');
    expect(relativeDate('2024-10-01', now)).toBe('2 years ago');
  });
  it('builds flags only from valid country codes', () => {
    expect(flagEmoji('US')).toBe('🇺🇸');
    expect(flagEmoji('usa')).toBe('');
    expect(flagEmoji('')).toBe('');
  });
  it('summarises ratings', () => {
    expect(summarise([5, 5, 4])).toEqual({ average: 4.7, count: 3, distribution: [2, 1, 0, 0, 0] });
    expect(summarise([]).average).toBe(0);
  });
  it('picks a stable avatar colour', () => {
    expect(avatarColor('Ann')).toBe(avatarColor('Ann'));
  });
});

describe('ProjectCard', () => {
  it('shows the reference layout: date, title, two tags + overflow, cost and duration', async () => {
    const onOpen = vi.fn();
    render(<ProjectCard p={project} onOpen={onOpen} />);
    const card = screen.getByRole('article', { name: 'Lead management' });
    expect(within(card).getByText('From: February 2023')).toBeTruthy();
    const tags = within(card).getByRole('list', { name: 'Tags' });
    expect(
      within(tags)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Marketing', 'SaaS', '+2and 2 more']);
    expect(within(card).getByText('$2,500–$5,000')).toBeTruthy();
    expect(within(card).getByText('1–3 months')).toBeTruthy();
    await userEvent.click(within(card).getByRole('button', { name: 'View 1 image of Lead management' }));
    const details = within(card).getByRole('link', { name: /View project details/ });
    expect(details.getAttribute('href')).toBe('/portfolio?project=p1');
    await userEvent.click(details);
    expect(onOpen).toHaveBeenCalledTimes(2);
    expect(onOpen).toHaveBeenLastCalledWith(0);
  });

  it('builds shareable detail links', () => {
    expect(projectHref('a b')).toBe('/portfolio?project=a%20b');
  });
});

describe('ProjectSection', () => {
  const shots = (n: number): ProjectView => ({
    ...project,
    images: Array.from({ length: n }, (_, i) => ({
      url: `/placeholders/s-${String(i + 1)}.svg`,
      alt: `Shot ${String(i + 1)}`,
      decorative: false,
    })),
  });
  const coverSrc = (card: HTMLElement) =>
    decodeURIComponent(
      within(card)
        .getByRole('button', { name: /^View \d+ images/ })
        .querySelector('img')
        ?.getAttribute('src') ?? '',
    );

  it("shows this project's screenshots; a thumbnail swaps the card image and details open on it", async () => {
    const onOpen = vi.fn();
    render(<ProjectSection p={shots(4)} onOpen={onOpen} />);
    const strip = screen.getByRole('list', { name: 'Lead management screenshots' });
    const thumbs = within(strip).getAllByRole('button');
    expect(thumbs).toHaveLength(4);
    expect(thumbs[0]?.getAttribute('aria-pressed')).toBe('true');
    const card = screen.getByRole('article', { name: 'Lead management' });
    expect(coverSrc(card)).toContain('s-1.svg');
    await userEvent.click(within(strip).getByRole('button', { name: 'Show image 3 of 4' }));
    expect(thumbs[2]?.getAttribute('aria-pressed')).toBe('true');
    expect(coverSrc(card)).toContain('s-3.svg');
    await userEvent.click(within(card).getByRole('link', { name: /View project details/ }));
    expect(onOpen).toHaveBeenLastCalledWith(2);
  });

  it('shows six thumbnails without an overflow tile', () => {
    render(<ProjectSection p={shots(6)} />);
    expect(within(screen.getByRole('list', { name: /screenshots/ })).getAllByRole('button')).toHaveLength(6);
  });

  it('collapses extra screenshots into a "+N" tile that opens the gallery at the first hidden one', async () => {
    const onOpen = vi.fn();
    render(<ProjectSection p={shots(9)} onOpen={onOpen} />);
    const strip = screen.getByRole('list', { name: /screenshots/ });
    expect(within(strip).getAllByRole('button')).toHaveLength(6);
    const more = within(strip).getByRole('button', { name: 'View all 9 images of Lead management' });
    expect(more.textContent).toContain('+4');
    await userEvent.click(more);
    expect(onOpen).toHaveBeenCalledWith(5);
  });

  it('has no strip for a single screenshot', () => {
    render(<ProjectSection p={shots(1)} />);
    expect(screen.queryByRole('list', { name: /screenshots/ })).toBeNull();
  });
});

describe('reviews', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    window.localStorage.clear();
    fetchMock.mockResolvedValue(new Response(null, { status: 202 }));
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('announces star ratings to assistive tech', () => {
    render(<Stars value={4} />);
    expect(screen.getByRole('img', { name: 'Rated 4 out of 5' })).toBeTruthy();
  });

  it('renders a review card like the reference and links to the original', () => {
    render(
      <ReviewList reviews={[review(1, { ongoing: true, sourceUrl: 'https://www.fiverr.com/x', response: 'Thank you!' })]} />,
    );
    const card = screen.getByRole('article', { name: 'Client 1' });
    expect(within(card).getByText('Ongoing collaboration')).toBeTruthy();
    expect(within(card).getByText('United States')).toBeTruthy();
    expect(within(card).getByText('last month').getAttribute('datetime')).toBe('2026-10-15');
    const link = within(card).getByRole('link', { name: /View the original review on Fiverr/ });
    expect(link.getAttribute('rel')).toContain('nofollow');
    expect(within(card).getByText('Cerfern’s response')).toBeTruthy();
  });

  it('pages through reviews', async () => {
    render(<ReviewList reviews={Array.from({ length: 8 }, (_, i) => review(i))} pageSize={6} />);
    expect(screen.getAllByRole('article')).toHaveLength(6);
    await userEvent.click(screen.getByRole('button', { name: 'Show more reviews (2)' }));
    expect(screen.getAllByRole('article')).toHaveLength(8);
    expect(screen.queryByRole('button', { name: /Show more/ })).toBeNull();
  });

  it('records one helpful vote and remembers it', async () => {
    render(<ReviewList reviews={[review(1)]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/v1/public/reviews/r1/helpful',
      expect.objectContaining({ method: 'POST', body: '{"helpful":true}' }),
    );
    expect(screen.getByRole('status').textContent).toBe('Thanks for your feedback.');
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Yes' }).disabled).toBe(true);
    expect(JSON.parse(window.localStorage.getItem('cf-review-votes') ?? '{}')).toEqual({ r1: 'yes' });
  });

  it('lets the visitor retry when the vote fails', async () => {
    fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
    render(<ReviewList reviews={[review(2)]} />);
    await userEvent.click(screen.getByRole('button', { name: 'No' }));
    expect(screen.getByRole('status').textContent).toMatch(/try again/);
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'No' }).disabled).toBe(false);
  });
});
