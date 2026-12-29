// VS Code can open this folder as "c:\", and Vitest loads itself twice unless the drive letter is a capital.
import { spawnSync } from 'node:child_process'
import { realpathSync } from 'node:fs'

const { status } = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', ...process.argv.slice(2)], { cwd: realpathSync.native('.'), stdio: 'inherit' })
process.exit(status ?? 1)
