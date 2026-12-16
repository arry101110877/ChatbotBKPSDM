import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ['@google/genai'],
  outputFileTracingExcludes: {
    '*': ['./knowledge-base/internal/**'],
  },
};

export default nextConfig;
