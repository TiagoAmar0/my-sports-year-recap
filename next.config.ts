import type { NextConfig } from 'next'

const config: NextConfig = {
  // Stops Next.js from generating AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
}

export default config
