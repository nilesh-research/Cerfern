import { notFound } from 'next/navigation';

/** Any unknown URL renders the branded 404 inside the site layout. */
export default function Missing(): never {
  notFound();
}
