// Gate D: can Apple's on-device model arrange a plan from an instruction?
// Runs the roadmap's example 5 times through `fm serve` and checks each answer.
// Usage: node scripts/gate-d.mjs. SHUFFLE=1 lists the items in a new random order each run.
// JUDGE=1 asks for each item's kind (easy or long) before its day.
// GEMINI=1 asks Gemini instead, with the key from GEMINI_API_KEY. The key is never printed.
/* eslint-disable @typescript-eslint/explicit-function-return-type */
import { spawn } from 'node:child_process'
import { request } from 'node:http'
import { rmSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'

const SOCKET = '/tmp/save-and-plan-gate-d.sock'
const RUNS = 5
const INSTRUCTION = 'easy meals on weekdays, the long one on Sunday'

const DAYS = [
  ['2026-11-16', 'Monday'],
  ['2026-11-17', 'Tuesday'],
  ['2026-11-18', 'Wednesday'],
  ['2026-11-19', 'Thursday'],
  ['2026-11-20', 'Friday'],
  ['2026-11-21', 'Saturday'],
  ['2026-11-22', 'Sunday']
]
const WEEKDAYS = new Set(DAYS.slice(0, 5).map(([day]) => day))
const SUNDAY = '2026-11-22'

const ITEMS = [
  { id: 'r1', title: 'Garlic butter pasta', note: 'quick weeknight dinner', minutes: 20 },
  { id: 'r2', title: 'Sheet-pan chicken fajitas', note: 'easy, one pan', minutes: 30 },
  { id: 'r3', title: 'Slow-braised beef short ribs', note: 'takes all afternoon', minutes: 210 },
  { id: 'r4', title: 'Egg fried rice', note: 'use leftover rice', minutes: 15 },
  { id: 'r5', title: 'Tomato basil soup', note: 'cozy and simple', minutes: 25 },
  { id: 'r6', title: 'Shrimp tacos', note: 'ready in 20 minutes', minutes: 20 },
  { id: 'r7', title: 'Homemade lasagna', note: 'for a lazy weekend', minutes: 90 }
]
const LONG = 'r3'
const EASY_MINUTES = 30

const dayField = (item) => ({
  type: 'string',
  enum: DAYS.map(([day]) => day),
  description: `Day for ${item.title}`
})
const field = (item) =>
  process.env.JUDGE === '1'
    ? {
        type: 'object',
        properties: {
          kind: {
            type: 'string',
            enum: ['easy', 'long'],
            description: `Is ${item.title} (${item.minutes} minutes) easy or long?`
          },
          day: dayField(item)
        },
        required: ['kind', 'day'],
        additionalProperties: false
      }
    : dayField(item)
const schemaFor = (items) => ({
  type: 'object',
  properties: Object.fromEntries(items.map((item) => [item.id, field(item)])),
  required: items.map((item) => item.id),
  additionalProperties: false
})

const shuffled = () =>
  process.env.SHUFFLE === '1'
    ? ITEMS.map((item) => [Math.random(), item])
        .sort((a, b) => a[0] - b[0])
        .map(([, item]) => item)
    : ITEMS

const messagesFor = (items) => [
  {
    role: 'system',
    content:
      'You arrange saved items into the days of a plan. Give every item exactly one day from the ' +
      "plan's days. Follow the user's instruction."
  },
  {
    role: 'user',
    content: [
      `Instruction: ${INSTRUCTION}`,
      '',
      'Days:',
      ...DAYS.map(([day, name]) => `- ${day} (${name})`),
      '',
      'Items:',
      ...items.map((i) => `- ${i.id}: ${i.title}. Note: ${i.note}. Length: ${i.minutes} minutes.`)
    ].join('\n')
  }
]

function call(path, body, timeout = 60_000) {
  return new Promise((resolve, reject) => {
    const req = request(
      {
        socketPath: SOCKET,
        path,
        method: body ? 'POST' : 'GET',
        headers: body ? { 'content-type': 'application/json' } : {},
        timeout
      },
      (res) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8')
          let json = null
          try {
            json = JSON.parse(text)
          } catch {
            // Not JSON.
          }
          resolve({ status: res.statusCode, json, text })
        })
      }
    )
    req.on('timeout', () => req.destroy(new Error('timed out')))
    req.on('error', reject)
    req.end(body ? JSON.stringify(body) : undefined)
  })
}

function check(answer) {
  const problems = []
  const ids = Object.keys(answer)
  for (const item of ITEMS) if (!(item.id in answer)) problems.push(`missing ${item.id}`)
  for (const id of ids) if (!ITEMS.some((i) => i.id === id)) problems.push(`unknown ${id}`)
  for (const [id, day] of Object.entries(answer)) {
    if (!DAYS.some(([d]) => d === day)) problems.push(`${id} on a day outside the plan: ${day}`)
  }
  if (answer[LONG] !== SUNDAY) problems.push(`the long one (${LONG}) is on ${answer[LONG]}`)
  for (const item of ITEMS) {
    if (item.minutes > EASY_MINUTES && WEEKDAYS.has(answer[item.id])) {
      problems.push(`${item.title} (${item.minutes} min) is on a weekday`)
    }
  }
  return problems
}

const GEMINI = process.env.GEMINI === '1'
const GEMINI_MODEL = process.env.IMAGE_MODEL ?? 'gemini-3.5-flash'

async function askApple(order) {
  const { status, json, text } = await call('/v1/chat/completions', {
    model: 'system',
    stream: false,
    messages: messagesFor(order),
    response_format: {
      type: 'json_schema',
      json_schema: { name: 'plan', strict: true, schema: schemaFor(order) }
    }
  })
  return { status, text, content: json?.choices?.[0]?.message?.content }
}

async function askGemini(order) {
  const [system, user] = messagesFor(order)
  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
    {
      method: 'POST',
      headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'content-type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system.content }] },
        contents: [{ role: 'user', parts: [{ text: user.content }] }],
        generationConfig: {
          responseMimeType: 'application/json',
          responseJsonSchema: schemaFor(order)
        }
      }),
      signal: AbortSignal.timeout(60_000)
    }
  )
  const text = await response.text()
  let json = null
  try {
    json = JSON.parse(text)
  } catch {
    // Not JSON.
  }
  const content = (json?.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('')
  return { status: response.status, text, content }
}

if (GEMINI && !process.env.GEMINI_API_KEY) {
  console.log('Set GEMINI_API_KEY first.')
  process.exit(1)
}
rmSync(SOCKET, { force: true })
const server = GEMINI
  ? null
  : spawn('/usr/bin/fm', ['serve', '--socket', SOCKET], { stdio: 'ignore' })
try {
  for (let i = 0; i < (GEMINI ? 0 : 100); i++) {
    try {
      if ((await call('/health', null, 1000)).status === 200) break
    } catch {
      // Not listening yet.
    }
    await sleep(100)
  }
  if (GEMINI) {
    console.log('Model:', GEMINI_MODEL)
  } else {
    const health = await call('/health', null, 1000)
    console.log(
      'Model available:',
      JSON.stringify(health.json?.models?.[0]?.available ?? health.json)
    )
  }

  let passed = 0
  for (let run = 1; run <= RUNS; run++) {
    const order = shuffled()
    let started = Date.now()
    let reply = await (GEMINI ? askGemini(order) : askApple(order))
    // The free tier allows only a few requests a minute, so a 429 waits and tries again.
    for (let wait = 0; GEMINI && reply.status === 429 && wait < 4; wait++) {
      console.log(`  rate limited, waiting 30 s`)
      await sleep(30_000)
      started = Date.now()
      reply = await askGemini(order)
    }
    const { status, text, content } = reply
    const ms = Date.now() - started
    if (status !== 200) {
      const detail = status === 429 ? text.replace(/\s+/g, ' ').slice(0, 1500) : text.slice(0, 300)
      console.log(`\nRun ${run}: HTTP ${status} in ${ms} ms: ${detail}`)
      continue
    }
    let answer
    try {
      answer = JSON.parse(content)
      if (process.env.JUDGE === '1') {
        answer = Object.fromEntries(Object.entries(answer).map(([id, v]) => [id, v?.day]))
      }
    } catch {
      console.log(`\nRun ${run}: not JSON in ${ms} ms: ${String(content).slice(0, 300)}`)
      continue
    }
    const problems = check(answer)
    if (problems.length === 0) passed++
    console.log(`\nRun ${run}: ${problems.length === 0 ? 'PASS' : 'FAIL'} in ${ms} ms`)
    for (const [day, name] of DAYS) {
      const titles = ITEMS.filter((i) => answer[i.id] === day).map((i) => i.title)
      console.log(`  ${name.padEnd(9)} ${titles.join(', ') || '-'}`)
    }
    for (const p of problems) console.log(`  problem: ${p}`)
  }
  console.log(`\n${passed} of ${RUNS} passed. Gate D needs 4.`)
} finally {
  server?.kill()
  rmSync(SOCKET, { force: true })
}
