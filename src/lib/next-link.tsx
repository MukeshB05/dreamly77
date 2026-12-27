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

function resolveHref(href: CompatLinkProps['href']): string {
  if (typeof href === 'string') return href;
  const pathname = href.pathname || '/';
  if (!href.query) return pathname;
  const params = new URLSearchParams();
  Object.entries(href.query).forEach(([k, v]) => {
    if (v !== undefined) params.set(k, String(v));
  });
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

const Link = React.forwardRef<HTMLAnchorElement, CompatLinkProps>(function Link(
  { href, prefetch: _prefetch, replace, scroll: _scroll, shallow: _shallow, passHref: _passHref, legacyBehavior: _legacy, target, ...rest },
  ref
) {
  const to = resolveHref(href);
  const isExternal = /^https?:\/\//i.test(to) || to.startsWith('mailto:') || to.startsWith('tel:') || target === '_blank';

  if (isExternal) {
    return <a ref={ref} href={to} target={target} {...rest} />;
  }

  return <RouterLink ref={ref} to={to} replace={replace} target={target} {...(rest as Omit<RouterLinkProps, 'to' | 'replace'>)} />;
});

export default Link;
