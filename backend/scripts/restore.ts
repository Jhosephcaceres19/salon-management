import { spawnSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const projectDirectory = resolve(import.meta.dirname, '..')
const file = process.argv[2]
if (!file) throw new Error('Uso: bun run restore -- ruta/al/respaldo.dump')
console.warn('La restauración reemplaza los datos actuales de PostgreSQL.')
const data = await readFile(resolve(file))
const result = spawnSync('docker', ['compose','exec','-T','postgres','sh','-c','pg_restore --clean --if-exists --no-owner -U "$POSTGRES_USER" -d "$POSTGRES_DB"'], { cwd: projectDirectory, input: data, encoding: 'buffer', maxBuffer: 1024 * 1024 * 1024 })
if (result.error) throw result.error
if (result.status !== 0) throw new Error(`pg_restore terminó con código ${result.status}: ${result.stderr.toString('utf8')}`)
console.log('Restauración completada.')
