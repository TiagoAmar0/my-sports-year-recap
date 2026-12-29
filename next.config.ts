import type { NextConfig } from 'next'

const config: NextConfig = {
  // Stops Next.js from generating AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
  // Lets a phone on the same Wi-Fi load the dev server (npm run phone).
  allowedDevOrigins: ['192.168.*.*', '10.*.*.*', '172.*.*.*'],
}

export default config
