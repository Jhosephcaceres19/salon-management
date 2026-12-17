import { spawnSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const projectDirectory = resolve(import.meta.dirname, '..')
const directory = process.env.BACKUP_DIR ?? join(projectDirectory, 'backups')
await mkdir(directory, { recursive: true })
const stamp = new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-')
const output = join(directory, `salon-${stamp}.dump`)
const result = spawnSync('docker', ['compose','exec','-T','postgres','sh','-c','pg_dump -Fc -U "$POSTGRES_USER" "$POSTGRES_DB"'], { cwd: projectDirectory, encoding: 'buffer', maxBuffer: 1024 * 1024 * 1024 })
if (result.error) throw result.error
if (result.status !== 0) throw new Error(`pg_dump terminó con código ${result.status}: ${result.stderr.toString('utf8')}`)
await writeFile(output, result.stdout)
console.log(`Copia creada: ${output}`)
