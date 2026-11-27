import path from 'node:path';
import type { NextConfig } from 'next';

const config: NextConfig = {
  agentRules: false,
  output: 'standalone',
  outputFileTracingRoot: path.resolve(__dirname, '../..'),
};
export default config;
