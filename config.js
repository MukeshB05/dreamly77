const envObj =
  (typeof import.meta !== 'undefined' && import.meta.env) ||
  (typeof process !== 'undefined' && process.env) ||
  {};

const rawSiteUrl = String(envObj.VITE_SITE_URL || envObj.NEXT_PUBLIC_SITE_URL || '')
  .trim()
  .replace(/^['"]|['"]$/g, '');

function resolveSiteUrl(url) {
  if (!url) return 'https://dreamly7.vercel.app';
  const withProtocol = /^https?:\/\//i.test(url) ? url : `https://${url}`;
  try {
    return new URL(withProtocol).origin;
  } catch {
    return 'https://dreamly7.vercel.app';
  }
}

export const site_name = 'Dreamly7';
export const site_brand = 'Dreamly7';
export const site_url = resolveSiteUrl(rawSiteUrl);
