import Link from 'next/link';

export default function NotFound() {
  return (
    <section className="cz-phero" style={{ minHeight: '60vh' }}>
      <div className="cz-wrap">
        <h1 className="cz-h1">Page not found</h1>
        <p>The page you’re looking for doesn’t exist or has moved.</p>
        <Link className="cz-btn" style={{ marginTop: 30 }} href="/">
          Back home
        </Link>
      </div>
    </section>
  );
}
