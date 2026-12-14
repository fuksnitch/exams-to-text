import { tableImage } from './grid.js'
import { cleanName, formatCell, readUnit, studyDate } from './lab.js'

function bands(from, to, active, gap = 3) {
  const result = []
  for (let i = from; i < to; i++) {
    if (!active(i)) continue
    const last = result.at(-1)
    if (last && i - last.end <= gap) last.end = i
    else result.push({ start: i, end: i })
  }
  return result
}

function removeLines({ pixels, w, margin, rows }) {
  const walls = []
  for (let x = 0; x < w; x++) {
    let n = 0
    for (let y = margin; y < rows; y++) if (pixels[y * w + x] < 135) n++
    if (n > (rows - margin) * 0.36) walls.push(x)
  }
  const dividers = bands(0, w, (x) => walls.includes(x), 9).map((b) => (b.start + b.end) >> 1)
  for (let y = margin; y < rows; y++) {
    const start = y * w
    for (const x of dividers) pixels.fill(255, start + Math.max(x - 8, 0), start + Math.min(w, x + 9))
    pixels.fill(255, start, start + 8)
    pixels.fill(255, start + w - 8, start + w)
  }
  // Track small residual curvature locally across a bent sheet.
  for (let x = 0; x < w; x += 100) {
    for (const { start, end } of bands(margin, rows, (y) => {
      let n = 0
      for (let k = 0; k < 100; k++) if (pixels[y * w + x + k] < 130) n++
      return n > 70
    })) {
      if (end - start > 15) continue
      for (let i = Math.max(start - 2, margin); i <= Math.min(end + 2, rows - 1); i++)
        pixels.fill(255, i * w + x, i * w + x + 100)
    }
  }
  return dividers.filter((x) => x > 30 && x < w - 30)
}

function crop({ pixels, w }, x0, y0, x1, y1, stretch = 1, threshold = 0) {
  const source = document.createElement('canvas')
  const width = (source.width = x1 - x0),
    height = (source.height = y1 - y0)
  const ctx = source.getContext('2d')
  const data = ctx.createImageData(width, height)
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const v = pixels[(y + y0) * w + x + x0],
        i = (y * width + x) * 4
      const gray = threshold ? (v > threshold ? 255 : 0) : v
      data.data[i] = data.data[i + 1] = data.data[i + 2] = gray
      data.data[i + 3] = 255
    }
  ctx.putImageData(data, 0, 0)
  if (stretch === 1) return source
  const scaled = document.createElement('canvas')
  scaled.width = width
  scaled.height = height * stretch
  scaled.getContext('2d').drawImage(source, 0, 0, width, scaled.height)
  return scaled
}

function columns(words, dividers, w) {
  const center = (word) => (word.bbox.x0 + word.bbox.x1) / 2
  const locate = (re) => words.find((word) => re.test(word.text))
  const result = locate(/резул|зультат|result/i)
  const units = locate(/ед[.,]|един|измер|units?|изм\./i)
  const norm = locate(/норм|реф[есc]р|значени|range/i)
  if (!result || (!units && !norm)) return
  const bounds = [0, ...dividers, w]
  if (dividers.length >= 2) {
    function cell(word) {
      if (!word) return
      const i = bounds.findIndex((x) => x > center(word))
      return [bounds[i - 1] + 6, bounds[i] - 6]
    }
    const value = cell(result),
      unit = cell(units),
      ref = cell(norm)
    if (value[0] < w * 0.12 || unit?.[0] === value[0] || ref?.[0] === value[0]) return
    return { name: [8, bounds[1] - 7], value, unit }
  }
  const r = center(result),
    u = units ? center(units) : null,
    f = norm ? center(norm) : null
  if (r < w * 0.2 || !u || !f || r >= Math.min(u, f) || Math.abs(u - f) < w * 0.06) return
  const mid = (a, b) => Math.round((a + b) / 2)
  const start = Math.max(Math.round(w * 0.2), Math.round(result.bbox.x0 - w * 0.04))
  return {
    name: [8, start],
    value: [start, mid(r, Math.min(u, f))],
    unit: u < f ? [mid(r, u), mid(u, f)] : [mid(u, f), w - 8],
  }
}

function rowSpans(grid, range, gap = 2) {
  const { w, pixels, rows, cut } = grid
  return bands(
    cut + 9,
    rows - 8,
    (y) => {
      let ink = 0
      for (let x = range[0] + 4; x < range[1] - 4; x++) if (pixels[y * w + x] < 155) ink++
      return ink >= 3 && ink < (range[1] - range[0]) * 0.88
    },
    gap,
  ).filter((b) => b.end - b.start >= 9)
}

// Put each cell in a separate padded slot before OCR. A skipped OCR word
// leaves an empty slot, so subsequent values cannot move up a row.
async function scanColumn(grid, range, spans, read, options = {}, threshold = 0) {
  const height = Math.max(68, ...spans.map((b) => b.end - b.start + 24))
  if (height * spans.length > 8000) return spans.map(() => ({ text: '', confidence: 0 }))
  const src = crop(grid, range[0], grid.cut, range[1], grid.rows, 1, threshold)
  const sheet = document.createElement('canvas')
  sheet.width = src.width + 30
  sheet.height = height * spans.length
  const ctx = sheet.getContext('2d')
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, sheet.width, sheet.height)
  for (const [i, b] of spans.entries()) {
    const top = Math.max(b.start - 4, grid.cut),
      h = b.end - top + 5
    ctx.drawImage(
      src,
      0,
      top - grid.cut,
      src.width,
      h,
      15,
      i * height + Math.floor((height - h) / 2),
      src.width,
      h,
    )
  }
  const lines = await read(sheet, options)
  const slots = spans.map(() => [])
  for (const line of lines)
    for (const word of line.words) {
      const i = Math.floor((word.bbox.y0 + word.bbox.y1) / 2 / height)
      slots[i]?.push(word)
    }
  return slots.map((words) => ({
    text: words
      .map((w) => w.text)
      .join(' ')
      .trim(),
    confidence: Math.min(...words.map((w) => w.confidence)),
  }))
}

function align(spans, available) {
  const center = (b) => (b.start + b.end) / 2
  return spans.map(
    (span) =>
      available.find(
        (other) => Math.abs(center(span) - center(other)) < (span.end - span.start) * 0.55,
      ) || span,
  )
}

// Only correct common glyph substitutions in names, never numeric values.
function normalName({ text, confidence }, above) {
  const title = above.map((l) => l.text).find((s) => /^определение\s/i.test(s) && cleanName(s))
  if (title) {
    const terms = title.toLowerCase().match(/[а-яёa-z]{6,}/g) || []
    if (terms.filter((word) => text.toLowerCase().includes(word)).length >= 2) return title
  }
  if (confidence < 65) return
  if (/^[СC][ОO0][ЭЗ3] \(Wester[ag]ren\)$/i.test(text)) return 'СОЭ (Westergren)'
  return cleanName(text.replace(/^[З3]озинофилы$/i, 'Эозинофилы'))
}

async function variants(grid, [a, b], read, threshold) {
  const pic = crop(grid, a, grid.cut + 12, b, grid.rows - 14, 1, threshold)
  const sheet = document.createElement('canvas')
  sheet.width = Math.max(500, Math.ceil(1.3 * pic.width + 20))
  sheet.height = 480
  const c = sheet.getContext('2d')
  c.fillStyle = 'white'
  c.fillRect(0, 0, sheet.width, sheet.height)
  for (let i = 0; i < 4; i++) {
    const h = 80 * (1 + i * 0.2)
    c.drawImage(pic, 10, 120 * i + 60 - h / 2, pic.width * (1 + i * 0.08), h)
  }
  return (await read(sheet)).map((l) => l.raw.trim())
}

// Tiny punctuation is easy to flatten during binarization. Require a separate
// descending glyph AND repeated OCR readings before accepting a comma.
function punctuation({ pixels, w }, range, span, text, other) {
  if (!/[.,]/.test(text)) return text
  const ink = (x, y) => pixels[y * w + x] < 175
  const glyphs = bands(
    ...range,
    (x) => {
      for (let y = span.start - 3; y <= span.end + 3; y++) if (ink(x, y)) return true
    },
    1,
  )
    .map(({ start, end }) => {
      let top = Infinity,
        bottom = 0
      for (let x = start; x <= end; x++)
        for (let y = span.start - 3; y <= span.end + 3; y++) {
          if (ink(x, y)) {
            top = Math.min(top, y)
            bottom = Math.max(bottom, y)
          }
        }
      return { top, bottom }
    })
    .filter((g) => g.bottom - g.top > 1)
  const p = text.search(/[.,]/)
  const mark = glyphs[p]
  if (
    p < 1 ||
    p >= text.length - 1 ||
    glyphs.length !== text.length ||
    !mark ||
    mark.bottom - mark.top > (span.end - span.start) * 0.55
  )
    return
  const baseline = (glyphs[p - 1].bottom + glyphs[p + 1].bottom) / 2
  const tail = mark.bottom - baseline
  const separator = tail >= 1.5 ? ',' : tail <= 0.5 ? '.' : null
  if (!separator) return
  const candidate = text.replace(/[.,]/, separator)
  if (candidate === text || other.filter((s) => s === candidate).length >= 2) return candidate
}

function bestUnit(readings) {
  const valid = readings
    .filter(Boolean)
    .map((word) => readUnit(word.text))
    .filter(Boolean)
  const options = new Set(valid)
  if (options.size !== 1) return
  if (valid.length >= 2 || readings.some((w) => w?.confidence >= 80 && readUnit(w.text))) return valid[0]
}

const unitConfig = { tessedit_char_whitelist: '0123456789^%/глмкчаснпфеодМЕ.' }

export async function readTable(canvas, read) {
  const grid = tableImage(canvas)
  if (!grid) return
  const { w, margin, cut, rows } = grid
  const walls = removeLines(grid)
  const labels = await read(crop(grid, 0, margin + 8, w, cut - 10, 1.3))
  const cols = columns(
    labels.flatMap((l) => l.words),
    walls,
    w,
  )
  if (!cols) {
    const header = labels.map((l) => l.raw).join(' ')
    if (/результат/i.test(header) && /единиц|норма|рефер|тест|показатель/i.test(header)) {
      const above = margin > 40 ? await read(crop(grid, 0, 0, w, margin - 12)) : []
      return { above, entries: [], reviews: [] }
    }
    return
  }
  const above = margin > 40 ? await read(crop(grid, 0, 0, w, margin - 12)) : []
  const dates = above
    .filter((l) => /взятия|забора|сдачи|исследования|выполнения|анализа/i.test(l.text))
    .map((l) => studyDate(l.text))
    .filter(Boolean)
  const date = new Set(dates).size === 1 ? dates[0] : undefined
  const entries = [],
    reviews = []
  const spans = rowSpans(grid, cols.value, 5)
  const report = { above, entries, reviews }
  if (!spans.length || spans.length > 90) return report
  const single = spans.length === 1 && rows - cut < 300
  const small = single && spans[0].end - spans[0].start < 25
  const nameBands = rowSpans(grid, cols.name)
  const names = single ? [{ start: cut + 7, end: rows - 10 }] : align(spans, nameBands)
  const unitSpans = cols.unit ? align(spans, rowSpans(grid, cols.unit)) : spans
  const name = await scanColumn(grid, cols.name, names, read)
  const vals = await scanColumn(grid, cols.value, spans, read)
  const nums = await scanColumn(
    grid,
    cols.value,
    spans,
    read,
    { tessedit_char_whitelist: '0123456789.,<>' },
    170,
  )
  const units = cols.unit ? await scanColumn(grid, cols.unit, unitSpans, read) : []
  const unit2 = cols.unit ? await scanColumn(grid, cols.unit, unitSpans, read, unitConfig) : []
  const unit3 = cols.unit ? await scanColumn(grid, cols.unit, unitSpans, read, unitConfig, 155) : []
  const extra =
    small && cols.unit ? (await variants(grid, cols.unit, read, 0)).map((text) => ({ text })) : []
  for (let i = 0; i < spans.length; i++) {
    if (/^общий анализ|^анализ крови/i.test(name[i].text)) continue
    const label = normalName(name[i], single ? above : [])
    const both = vals[i].text.match(
      /^([<>≤≥]?\s*\d+(?:[.,]\d+)?)\s+\(?((?:положительн|отрицательн)[а-я]+)\)?$/i,
    )
    const v = both ? both[1] : vals[i].text
    const numeric = /\d/.test(v)
    const unit = bestUnit([units[i], unit2[i], unit3[i], ...extra])
    let result = v
    if (small && numeric)
      result = punctuation(grid, cols.value, spans[i], v, await variants(grid, cols.value, read, 120))
    const ok =
      vals[i].confidence >= 72 &&
      (!numeric || (v === nums[i].text && nums[i].confidence >= 72 && (!cols.unit || unit)))
    const item = label && ok && result && formatCell(label, result, unit, both?.[2])
    if (item) entries.push({ date, item })
    else
      reviews.push({
        name: (name[i].confidence >= 80 && label) || 'Строка ' + (i + 1),
        y: grid.relativeY(spans[i].start),
      })
  }
  // Look for names whose result column was blank. Don't silently shift the next row up.
  if (!single) {
    const missing = nameBands.filter(
      (b) =>
        b.end - b.start >= 15 &&
        b.end - b.start < 70 &&
        !spans.some((s) => b.start <= s.end && b.end >= s.start),
    )
    if (missing.length && missing.length < 80) {
      const words = await scanColumn(grid, cols.name, missing, read)
      for (const [i, word] of words.entries()) {
        const label = normalName(word, [])
        if (label) reviews.push({ name: label, y: grid.relativeY(missing[i].start) })
      }
    }
  }
  return report
}
