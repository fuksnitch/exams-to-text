import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const dir = mkdtempSync(join(tmpdir(), 'exams-'))
const url = process.argv[2] || 'http://localhost:3000/'
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || '/usr/bin/chromium' })
try {
  execFileSync('python', ['tests/fixtures.py', dir])
  execFileSync('python', ['tests/table.py', dir])
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    permissions: ['clipboard-read', 'clipboard-write'],
  })
  page.on('pageerror', (e) => console.error(e))
  page.on('console', (m) => {
    if (m.type === 'error') console.error(m.text())
  })
  const requests = []
  page.on('request', (r) => requests.push([r.method(), r.url()]))
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'share', { value: undefined, configurable: true })
  })
  await page.goto(url)
  assert(await page.locator('#share').isHidden())
  const load = async (...names) => {
    await page.locator('#pick').setInputFiles(names.map((n) => join(dir, n)))
    await page.locator('#progress').waitFor({ state: 'hidden', timeout: 120000 })
    const text = await page.locator('textarea').inputValue()
    if (names.length > 2) console.log(text)
    return text
  }
  const clear = () => page.locator('#clear').click()
  const fit = async () => assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  await fit()
  const text = await load(
    'lab.pdf',
    'ecg.jpg',
    'error.pdf',
    'doctor.png',
    'error.heic',
    'error.png',
    'scan.pdf',
    'english.png',
  )
  await fit()
  const result = page.locator('textarea')
  for (const s of [
    'Лабораторные исследования',
    '13.03.2026',
    '5,4',
    '<0,5',
    '>120,7',
    'отрицательно',
    'Инструментальные и функциональные исследования',
    'ЭКГ',
    '14.03.2026',
    '72',
    'синусовый ритм',
    'Заключения врачей',
    'кардиолога',
    '15.03.2026',
    'не подтвержден',
    'повторном осмотре',
    '10.03.2026',
    '11.03.2026',
    '135',
    '139',
    'Glucose',
  ])
    assert(text.includes(s), s)
  for (const s of ['<0,5', '>120,7']) assert.equal(text.split(s).length - 1, 2)
  assert(!/Тестов|Макетович|Паспорт|1990|000000|3,9-5,8|неразборчиво|Калий/.test(text))
  assert.match(await page.locator('#alerts').innerText(), /Сверить: Калий/)
  for (const name of ['error.pdf', 'error.png', 'error.heic', 'JPEG'])
    assert((await page.locator('#alerts').innerText()).includes(name))
  await page.getByRole('button', { name: /Сверить стр. 1 · lab.pdf/ }).click()
  await page.locator('#original').evaluate((img) => img.decode())
  await page.locator('#jump').click()
  const corrected = text.replace('отрицательно.', 'отрицательно, Калий: 4,3 ммоль/л.')
  await result.fill(corrected)
  assert.equal(await result.inputValue(), corrected)
  await page.locator('#copy').click()
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), corrected)
  await page.evaluate(() => {
    window.payloads = []
    Object.defineProperty(navigator, 'share', { value: async (value) => window.payloads.push(value) })
  })
  await result.press('End')
  await page.keyboard.insertText(' ')
  const edited = await result.inputValue()
  assert.deepEqual(await page.evaluate(() => window.payloads), [])
  await page.locator('#share').click()
  assert.deepEqual(await page.evaluate(() => window.payloads), [{ text: edited }])
  await clear()
  assert.equal(await result.inputValue(), '')
  assert.equal(await page.locator('.source').count(), 0)
  assert.equal(await load('lab.pdf', 'other.pdf'), '')
  assert.match(await page.locator('#alerts').innerText(), /разным пациентам/)
  await page.getByRole('button', { name: 'Убрать other.pdf' }).click()
  assert((await result.inputValue()).includes('5,4'))
  await clear()
  const count = requests.length
  await load('lab.pdf')
  assert(!requests.slice(count).some(([, u]) => u.includes('tesseract') || u.includes('traineddata')))
  await clear()
  await page.locator('#pick').setInputFiles(join(dir, 'scan.pdf'))
  await page.locator('#progress').waitFor({ state: 'visible' })
  await clear()
  await load('lab.pdf')
  assert(!(await result.inputValue()).includes('Гемоглобин'))
  await clear()
  const angled = await load('angled.jpg')
  assert(angled.includes('07.04.2025: Гемоглобин: 146 г/л, Эритроциты: 4.80 10^12/л'))
  assert(angled.includes('Нейтрофилы: 58.10 %'))
  assert(!/115-155|1970|08.04.2025|09.04.2025|заказ|Клиника|Тестович|образца/.test(angled))
  await fit()
  await clear()
  const cells = await load('cells.jpg')
  assert(!cells.includes('50-100'))
  if (!cells.includes('72,0 мкмоль/л')) {
    assert.equal(cells, '')
    await page.locator('#alerts button').last().click()
    await page.locator('#original').evaluate((img) => img.decode())
    await page.locator('#jump').click()
  }
  await clear()
  assert.equal(await load('tiny.jpg'), '')
  assert.match(await page.locator('#alerts').innerText(), /ближе/)
  await clear()
  assert(
    requests.every(
      ([verb, u]) =>
        verb === 'GET' && (u.startsWith('blob:') || new URL(u).origin === new URL(url).origin),
    ),
  )
  console.log('OK', url)
} finally {
  await browser.close()
  rmSync(dir, { recursive: true })
}
