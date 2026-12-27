import React from 'react';
import { Link as RouterLink, type LinkProps as RouterLinkProps } from 'react-router-dom';

type CompatLinkProps = Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> & {
  href: string | { pathname?: string; query?: Record<string, string | number | undefined> };
  prefetch?: boolean;
  replace?: boolean;
  scroll?: boolean;
  shallow?: boolean;
  passHref?: boolean;
  legacyBehavior?: boolean;
};

function sanitizeUrl(url: string): string {
  const trimmed = url.trim();
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return '/';
  return trimmed || '/';
}

function resolveHref(href: CompatLinkProps['href']): string {
  if (typeof href === 'string') return sanitizeUrl(href);
  const pathname = sanitizeUrl(href.pathname || '/');
  if (!href.query) return pathname;
  const params = new URLSearchParams();
  Object.entries(href.query).forEach(([k, v]) => {
    if (v !== undefined) params.set(k, String(v));
  });
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

const Link = React.forwardRef<HTMLAnchorElement, CompatLinkProps>(function Link(
  { href, prefetch: _prefetch, replace, scroll: _scroll, shallow: _shallow, passHref: _passHref, legacyBehavior: _legacy, target, rel, ...rest },
  ref
) {
  const to = resolveHref(href);
  const isExternal = /^https?:\/\//i.test(to) || to.startsWith('mailto:') || to.startsWith('tel:') || target === '_blank';
  const safeRel = target === '_blank' ? (rel || 'noopener noreferrer') : rel;

  if (isExternal) {
    return <a ref={ref} href={to} target={target} rel={safeRel} {...rest} />;
  }

  return <RouterLink ref={ref} to={to} replace={replace} target={target} rel={safeRel} {...(rest as Omit<RouterLinkProps, 'to' | 'replace'>)} />;
});

export default Link;
