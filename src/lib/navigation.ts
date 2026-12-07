import {
  ReadonlyURLSearchParams,
  useParams as useNextParams,
  usePathname as useNextPathname,
  useSearchParams as useNextSearchParams,
} from 'next/navigation';

/**
 * App Router navigation hooks with their App Router types. The project also has a `pages/` directory (the API
 * catch-all route), which makes Next.js type these hooks as nullable for Pages Router use. Components here only
 * render in the App Router, where the values are always present.
 */
export { useRouter } from 'next/navigation';

export function useSearchParams(): ReadonlyURLSearchParams {
  return useNextSearchParams() ?? new ReadonlyURLSearchParams();
}
export function usePathname(): string {
  return useNextPathname() ?? '/';
}
export function useParams(): Record<string, string | string[]> {
  return useNextParams() ?? {};
}
