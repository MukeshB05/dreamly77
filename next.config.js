/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(process.env.CF_PAGES ? {} : { output: 'standalone' }),
  images: { unoptimized: true },
};

module.exports = nextConfig;
