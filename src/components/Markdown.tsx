import ReactMarkdown from 'react-markdown';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import { safeHref } from '@/lib/format';

/** Markdown rendering with a strict sanitiser (no raw HTML, http(s)/relative links only). */
const schema = {
  ...defaultSchema,
  tagNames: ['p', 'ul', 'ol', 'li', 'strong', 'em', 'a', 'h3', 'h4', 'br', 'blockquote', 'code'],
  protocols: { href: ['http', 'https', 'mailto'] },
};

export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={className}>
      <ReactMarkdown
        rehypePlugins={[[rehypeSanitize, schema]]}
        skipHtml
        components={{
          h1: ({ children: c }) => <h3>{c}</h3>,
          h2: ({ children: c }) => <h3>{c}</h3>,
          a: ({ href, children: c }) => {
            const safe = href ? (href.startsWith('mailto:') ? href : safeHref(href)) : undefined;
            if (!safe) return <span>{c}</span>;
            const ext = /^https?:/.test(safe);
            return (
              <a className="cz-link" href={safe} {...(ext ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
                {c}
              </a>
            );
          },
        }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
