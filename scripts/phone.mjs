// Dev server over HTTPS for phones on the same Wi-Fi. Video encoding only works on HTTPS pages.
// Uses its own self-signed certificate, so nothing is added to this computer's trusted certificates.
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { networkInterfaces } from 'node:os'

const ips = Object.values(networkInterfaces()).flat().filter((i) => i.family === 'IPv4' && !i.internal).map((i) => i.address)
const [key, cert] = ['certificates/key.pem', 'certificates/cert.pem']

if (!existsSync(cert)) {
  mkdirSync('certificates', { recursive: true })
  const names = ['DNS:localhost', ...ips.map((ip) => `IP:${ip}`)].join(',')
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '90', '-keyout', key, '-out', cert,
    '-subj', '/CN=my-sports-year-dev', '-addext', `subjectAltName=${names}`], { stdio: 'ignore' })
}

console.log(`\nOpen on your phone and accept the certificate warning:\n${ips.map((ip) => `  https://${ip}:3000/demo`).join('\n')}\n`)
spawn(process.execPath, ['node_modules/next/dist/bin/next', 'dev', '-H', '0.0.0.0', '--experimental-https',
  '--experimental-https-key', key, '--experimental-https-cert', cert], { stdio: 'inherit' })
