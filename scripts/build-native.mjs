// Compiles the Swift helpers into resources/bin when a source is newer than its binary.
import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, statSync } from 'node:fs'

const helpers = [{ source: 'native/read-text.swift', binary: 'resources/bin/read-text' }]

mkdirSync('resources/bin', { recursive: true })
for (const { source, binary } of helpers) {
  if (existsSync(binary) && statSync(binary).mtimeMs >= statSync(source).mtimeMs) continue
  console.log(`Compiling ${source}`)
  execFileSync('swiftc', ['-O', source, '-o', binary], { stdio: 'inherit' })
}
