import { positionedTable } from './lab.js'
import { readTable } from './table.js'
import { assemble, unclear } from './assemble.js'

const lib = new URL('./lib/', import.meta.url).href

export function textRows(items, positioned = false) {
  // Sort positioned PDF fragments by baseline, then by column.
  const rows = []
  for (const item of items.filter((i) => i.str?.trim()).sort((a, b) => b.transform[5] - a.transform[5])) {
    const y = item.transform[5]
    const last = rows.at(-1)
    if (last && Math.abs(last.y - y) <= Math.max(2, item.height * 0.32)) last.parts.push(item)
    else rows.push({ y, parts: [item] })
  }
  return rows.map(({ parts }) => {
    let end,
      text = ''
    for (const item of parts.sort((a, b) => a.transform[4] - b.transform[4])) {
      const x = item.transform[4]
      if (x - end > Math.max(0.6, item.height * 0.13)) text += ' '
      text += item.str
      end = x + item.width
    }
    const row = { text: text.trim() }
    if (positioned)
      row.words = parts.map((part) => ({
        text: part.str.trim(),
        confidence: 100,
        bbox: { x0: part.transform[4], x1: part.transform[4] + part.width },
      }))
    return row
  })
}

export function ocrRows(blocks) {
  const result = []
  for (const block of blocks ?? [])
    for (const par of block.paragraphs)
      for (const line of par.lines) {
        const raw = line.text.trim()
        if (!raw) continue
        const text = line.words
          .map(({ text, confidence }) => {
            const critical = /[\d<>,%]/.test(text)
            return confidence < (critical ? 72 : 46) ? unclear : text
          })
          .join(' ')
          .replace(/(?:\[неразборчиво\]\s*){2,}/g, unclear + ' ')
          .trim()
        result.push({
          raw,
          text: text || unclear,
          words: line.words.map(({ text, confidence, bbox }) => ({ text, confidence, bbox })),
        })
      }
  return result
}

function createOCR(signal, progress) {
  let worker, rejectJob
  function stop() {
    worker?.terminate()
    worker = null
    rejectJob?.(signal.reason || Error())
  }
  signal.addEventListener('abort', stop)
  return {
    async read(canvas, options = { rotateAuto: true }) {
      signal.throwIfAborted()
      const error = new Promise((_, reject) => {
        rejectJob = reject
      })
      const timeout = setTimeout(stop, 120000)
      try {
        if (!worker) {
          const { default: Tesseract } = await import('./lib/tesseract.esm.min.js')
          signal.throwIfAborted()
          const init = Tesseract.createWorker(['rus', 'eng'], 1, {
            workerPath: lib + 'worker.min.js',
            workerBlobURL: false,
            corePath: lib,
            langPath: lib.slice(0, -1),
            cacheMethod: 'none',
            errorHandler: stop,
            logger: (m) => {
              if (m.status === 'recognizing text') progress(m.progress)
            },
          })
          worker = await Promise.race([init, error])
          worker.worker.onerror = stop
          await Promise.race([
            worker.setParameters({ tessedit_pageseg_mode: '6', user_defined_dpi: '300' }),
            error,
          ])
        }
        const { data } = await Promise.race([worker.recognize(canvas, options, { blocks: true }), error])
        return ocrRows(data.blocks)
      } finally {
        clearTimeout(timeout)
        rejectJob = null
      }
    },
    close() {
      signal.removeEventListener('abort', stop)
      stop()
    },
  }
}

async function photo(file, canvas) {
  const image = new Image()
  image.src = URL.createObjectURL(file)
  try {
    await image.decode()
    const scale = Math.min(2, 2600 / Math.max(image.width, image.height))
    canvas.width = image.width * scale
    canvas.height = image.height * scale
    const ctx = canvas.getContext('2d')
    ctx.fillStyle = 'white'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height)
  } finally {
    URL.revokeObjectURL(image.src)
  }
}

async function openPDF(file) {
  const pdf = await import('./lib/pdf.min.mjs')
  pdf.GlobalWorkerOptions.workerSrc = lib + 'pdf.worker.min.mjs'
  return pdf.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
    cMapUrl: lib + 'cmaps/',
    standardFontDataUrl: lib + 'standard_fonts/',
    wasmUrl: lib + 'wasm/',
    iccUrl: lib + 'iccs/',
    verbosity: 0,
  })
}

async function pdfPage(page, canvas) {
  const { width, height } = page.getViewport({ scale: 1 })
  const viewport = page.getViewport({ scale: 2600 / Math.max(width, height) })
  canvas.width = Math.ceil(viewport.width)
  canvas.height = Math.ceil(viewport.height)
  const content = await page.getTextContent().catch(() => ({ items: [] }))
  const lines = textRows(content.items, true)
  await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise
  // A page number or a scanner watermark alone isn't a usable text layer.
  return lines.some(
    (l) => /\p{L}{2}/u.test(l.text) && !/^(?:стр\.?|страница|page|camscanner|scanned with)/i.test(l.text),
  )
    ? lines
    : []
}

function preview(canvas) {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) => (blob ? resolve(URL.createObjectURL(blob)) : reject(Error())),
      'image/jpeg',
      0.91,
    ),
  )
}

export function release(documents) {
  for (const doc of documents) for (const page of doc.pages) URL.revokeObjectURL(page.preview)
}

// Files stay in memory. The caller owns the preview URLs until release().
export async function recognize(
  files,
  { signal = new AbortController().signal, onProgress = () => {} } = {},
) {
  const documents = []
  let current
  const report = (stage, fraction = 0) => onProgress({ ...current, stage, fraction })
  let pass = 0
  const ocr = createOCR(signal, (fraction) => {
    const progress = pass ? Math.min(0.97, (pass - 1 + fraction) / 10) : fraction
    report('Распознавание', progress)
  })
  const canvas = document.createElement('canvas')
  try {
    for (const file of files) {
      signal.throwIfAborted()
      const doc = { file, pages: [], warnings: [] }
      documents.push(doc)
      current = { file, index: documents.length, count: files.length, number: 1, total: 1 }
      report('Чтение')
      let task
      try {
        let pdf
        if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
          task = await openPDF(file)
          pdf = await task.promise
          current.total = pdf.numPages
        } else if (
          !/\.(?:png|jpe?g|heic|heif)$/i.test(file.name) &&
          !/^image\/(png|jpeg|heic|heif)$/i.test(file.type)
        ) {
          throw Error()
        }
        for (let number = 1; number <= current.total; number++) {
          signal.throwIfAborted()
          current.number = number
          report('Чтение')
          let page
          try {
            let lines = []
            if (pdf) {
              page = await pdf.getPage(number)
              lines = await pdfPage(page, canvas)
            } else await photo(file, canvas)
            signal.throwIfAborted()
            const source = lines.length ? 'PDF' : 'OCR'
            const ref = { number, source, preview: await preview(canvas), lines }
            doc.pages.push(ref)
            if (lines.length) ref.table = positionedTable(lines)
            else {
              report('Распознавание')
              pass = 0
              const table = await readTable(canvas, (image, options = {}) => {
                pass++
                return ocr.read(image, options)
              })
              if (table) {
                ref.lines = table.above
                ref.table = { entries: table.entries, reviews: table.reviews }
              } else {
                pass = 0
                ref.lines = await ocr.read(canvas)
                const words = ref.lines.flatMap((line) => line.words)
                const readable = words.filter(
                  (word) => word.confidence >= 72 && /[а-яёa-z]{3}/i.test(word.text),
                )
                ref.table = positionedTable(ref.lines)
                if (
                  !ref.table &&
                  !ref.lines.some((line) =>
                    /заключен|консультац|кардиолог|ЭКГ|УЗИ|томограф|рентген/i.test(line.text),
                  ) &&
                  (!readable.length || (words.length >= 6 && readable.length < words.length * 0.08))
                ) {
                  ref.table = { entries: [], reviews: [] }
                }
              }
            }
          } catch (e) {
            signal.throwIfAborted()
            const heic = /hei[cf]/i.test(file.type + file.name)
            doc.warnings.push({
              file,
              number,
              message: heic
                ? 'Браузер не открыл HEIC. Сохраните фото в JPEG или сделайте снимок экрана и добавьте его.'
                : 'Не удалось прочитать страницу. Попробуйте другое фото или PDF.',
            })
          } finally {
            page?.cleanup()
            canvas.width = canvas.height = 0
          }
          report('Готово', 1)
        }
      } catch (e) {
        signal.throwIfAborted()
        doc.warnings.push({
          file,
          message:
            e?.name === 'PasswordException'
              ? 'PDF защищён паролем. Добавьте копию без пароля.'
              : 'Не удалось прочитать файл. Проверьте формат и содержимое.',
        })
      } finally {
        await task?.destroy().catch(() => {})
      }
    }
    signal.throwIfAborted()
    return { documents, ...assemble(documents) }
  } catch (error) {
    release(documents)
    throw error
  } finally {
    ocr.close()
  }
}
