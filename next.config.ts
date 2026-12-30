import type { NextConfig } from 'next';
import { version } from './package.json';
// A static export runs on Firebase Hosting now and inside a Capacitor shell later.
const config: NextConfig = { output: 'export', images: { unoptimized: true }, reactStrictMode: false, agentRules: false, env: { NEXT_PUBLIC_VERSION: version } };
export default config;
