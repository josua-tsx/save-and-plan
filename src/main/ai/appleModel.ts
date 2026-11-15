import { execFileSync, spawn } from 'node:child_process'
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { setTimeout as sleep } from 'node:timers/promises'

export interface ChatRequest {
  messages: { role: 'system' | 'user'; content: string }[]
  schema: object
}

/** Resolves with the reply's text. */
export type Chat = (request: ChatRequest) => Promise<string>

/** The model declined to answer. Asking again gives the same result. */
export class ModelRefusedError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ModelRefusedError'
  }
}

export type Launch = (socketPath: string) => {
  pid?: number
  exited: Promise<void>
  kill(): void
}

/** A crash skips `stop`, so the next start looks for the server it left behind. */
export interface Processes {
  isOurServer(pid: number): boolean
  kill(pid: number): void
}

const FM = '/usr/bin/fm'
const POLL_MS = 100
const PROBE_TIMEOUT_MS = 1_000
const CHAT_TIMEOUT_MS = 30_000

const launchFm: Launch = (socketPath) => {
  const child = spawn(FM, ['serve', '--socket', socketPath], { stdio: 'ignore' })
  const exited = new Promise<void>((resolve) => {
    child.once('exit', () => resolve())
    child.once('error', () => resolve())
  })
  return { pid: child.pid, exited, kill: () => void child.kill() }
}

const systemProcesses = (socketPath: string): Processes => ({
  isOurServer(pid) {
    try {
      const command = execFileSync('ps', ['-p', String(pid), '-o', 'command='], {
        encoding: 'utf8'
      })
      return command.includes(`fm serve --socket ${socketPath}`)
    } catch {
      return false
    }
  },
  kill(pid) {
    try {
      process.kill(pid)
    } catch {
      // Already gone.
    }
  }
})

function parseJson(bytes: Buffer): unknown {
  try {
    return JSON.parse(bytes.toString('utf8'))
  } catch {
    return null
  }
}

/** Global fetch can't reach a Unix socket, so this uses node:http. */
function call(
  socketPath: string,
  path: string,
  body: unknown,
  timeoutMs: number
): Promise<{ status: number; json: unknown }> {
  return new Promise((resolve, reject) => {
    const req = request(
      {
        socketPath,
        path,
        method: body === undefined ? 'GET' : 'POST',
        headers: body === undefined ? {} : { 'content-type': 'application/json' },
        timeout: timeoutMs
      },
      (res) => {
        const chunks: Buffer[] = []
        res.on('data', (chunk: Buffer) => chunks.push(chunk))
        res.on('error', reject)
        res.on('end', () => {
          resolve({ status: res.statusCode ?? 0, json: parseJson(Buffer.concat(chunks)) })
        })
      }
    )
    req.on('timeout', () => req.destroy(new Error(`Apple model timed out after ${timeoutMs} ms`)))
    req.on('error', reject)
    req.end(body === undefined ? undefined : JSON.stringify(body))
  })
}

/** Runs `fm serve` on a Unix socket from the first chat until `stop`, restarting it if it exits. */
export function createAppleModel({
  socketPath,
  launch = launchFm,
  startTimeoutMs = 10_000,
  processes = systemProcesses(socketPath)
}: {
  socketPath: string
  launch?: Launch
  startTimeoutMs?: number
  processes?: Processes
}): { chat: Chat; stop(): void } {
  const pidFile = `${socketPath}.pid`
  let server: ReturnType<Launch> | null = null
  let starting: Promise<void> | null = null
  let stopped = false

  function stopLeftover(): void {
    let pid: number
    try {
      pid = Number(readFileSync(pidFile, 'utf8'))
    } catch {
      return
    }
    if (Number.isInteger(pid) && pid > 0 && processes.isOurServer(pid)) processes.kill(pid)
    rmSync(pidFile, { force: true })
  }

  async function start(): Promise<void> {
    stopLeftover()
    rmSync(socketPath, { force: true })
    const proc = launch(socketPath)
    server = proc
    if (proc.pid) writeFileSync(pidFile, String(proc.pid))
    void proc.exited.then(() => {
      if (server === proc) server = null
    })
    const deadline = Date.now() + startTimeoutMs
    while (server === proc && Date.now() < deadline) {
      try {
        if ((await call(socketPath, '/health', undefined, PROBE_TIMEOUT_MS)).status === 200) return
      } catch {
        // Not listening yet.
      }
      await sleep(POLL_MS)
    }
    proc.kill()
    if (server === proc) server = null
    throw new Error('Apple model did not start')
  }

  function ready(): Promise<void> {
    if (stopped) return Promise.reject(new Error('Apple model stopped'))
    if (!starting && server) return Promise.resolve()
    starting ??= start().finally(() => {
      starting = null
    })
    return starting
  }

  return {
    async chat({ messages, schema }) {
      await ready()
      const health = await call(socketPath, '/health', undefined, PROBE_TIMEOUT_MS)
      const models = (health.json as { models?: { available?: boolean }[] } | null)?.models
      if (models?.[0]?.available === false) throw new Error('Apple model unavailable')

      const { status, json } = await call(
        socketPath,
        '/v1/chat/completions',
        {
          model: 'system',
          stream: false,
          messages,
          response_format: {
            type: 'json_schema',
            json_schema: { name: 'result', strict: true, schema }
          }
        },
        CHAT_TIMEOUT_MS
      )
      if (status !== 200) {
        const message = (json as { error?: { message?: unknown } } | null)?.error?.message
        if (status === 500 && typeof message === 'string' && /guardrail/i.test(message)) {
          throw new ModelRefusedError(message)
        }
        throw new Error(`Apple model HTTP ${status}`)
      }
      const content = (json as { choices?: { message?: { content?: unknown } }[] } | null)
        ?.choices?.[0]?.message?.content
      if (typeof content !== 'string') throw new Error('Apple model gave no answer')
      return content
    },
    stop() {
      stopped = true
      server?.kill()
      server = null
      rmSync(pidFile, { force: true })
    }
  }
}
