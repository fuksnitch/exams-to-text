// A result only comes from its own cell or a complete, unambiguous text line.
const numeric = /^(?:[<>≤≥]\s*)?\d+(?:[.,]\d+)?$/
const qualitative =
  /^(?:положительн(?:о|ый|ая|ое|ые)|отрицательн(?:о|ый|ая|ое|ые)|(?:не )?(?:обнаружен[аоы]?|выявлен[аоы]?)|сомнительн(?:о|ый|ая)|negative|positive)$/i
const metadata =
  /(?:клиник|лаборатор|заказ|образ[це]|подпис|врач|полис|пациент|телефон|адрес|страхов|серия|ф\.?и\.?о|отделени|исполнитель|референ|комментар|материал|взятия|доставк|выдач|паспорт|дата|номер|штрихкод|печать|лицензи|страница|гбуз|служебн|регистрац|наименован|норм[аы]|должност|примечание|результат|критичност|отклонени|документ|биоматериал|фамилия|контакт|код теста|контрол[ья]|срок|снилс|[№@]|[а-яё]+(?:ова|евна|ович|евич)\s+[А-ЯЁ]\.)/i
const datePattern = /(?<!\d)(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?!\d)/
const taken =
  /(?:дата(?:\s*[/,]\s*время)?\s+)?(?:взятия|забора|сдачи|исследования|выполнения|анализа)(?:\s+(?:био)?материала|\s+(?:крови|мочи|пробы|исследования))?\s*[:.-]?\s*$/i
const heading =
  /^(?:общий |клинический |биохимический )?анализ (?:крови|мочи)|^blood test|^лабораторные исследования|^биохимия|^оак|^оам/i
const resultPattern =
  /(?:^|\s|:)([<>≤≥]?\s*\d+(?:[.,]\d+)?|(?:положительн|отрицательн|сомнительн)[а-я]*|(?:не )?(?:обнаружен|выявлен)[а-я]*|negative|positive)(?=\s|$)/gi

export function studyDate(line) {
  for (const match of line.matchAll(new RegExp(datePattern, 'g'))) {
    const prefix = line.slice(0, match.index).trim()
    if (/выдач|доставк|распечат/i.test(prefix.split(/[,;]/).at(-1))) continue
    if (
      !(
        taken.test(prefix) ||
        !prefix ||
        (heading.test(prefix) && !/дат|достав|выда|рожден|печати/i.test(prefix))
      )
    )
      continue
    const [, day, month, year] = match
    const d = new Date(+year, +month - 1, +day)
    if (d.getFullYear() === +year && d.getMonth() === +month - 1 && d.getDate() === +day)
      return day.padStart(2, '0') + '.' + month.padStart(2, '0') + '.' + year
  }
}

const unitSyntax =
  /^(?:%|‰|(?:10(?:\^[0-9]{1,2}|[⁰¹²³⁴⁵⁶⁷⁸⁹]+)|[мкнгпфдµμmuknfp]?(?:мк|м)?(?:г|моль|ед|ме|л|кат|копий|кл|с|mol|iu|g|l|u)|мм|мкм|пг|фл|сек|мин|ч|ед\.?|балл|ng|pg|fl|[смд]л|коe|кое)(?:[./·*](?:д?[лl]|[мкµμm]{1,2}[лl]|час|мин|с|ч|г|мм[³3]|моль|кг|м[²2]|h|s|mol)){0,3}|s\/co|coi|кп|усл\.?ед\.?|индекс)$/iu
export function readUnit(text) {
  const unit = text.replace(/\s+/g, '').replace(/^(10)\*\*/, '$1^')
  if (!unitSyntax.test(unit)) return
  return unit
}

export function cleanName(text) {
  const s = text.replace(/\s+/g, ' ').replace(/^[|: ]+|[|: ]+$/g, '')
  if (
    s.length < 2 ||
    s.length > 145 ||
    metadata.test(s) ||
    heading.test(s) ||
    !/\p{L}{2}/u.test(s) ||
    /[?<>\[\]{}=]|\.{2,}|\d{5,}|^\d{2}[./-]\d{2}/u.test(s) ||
    /^(?:[А-ЯЁ][а-яё-]+ ){2}[А-ЯЁ][а-яё-]+$/.test(s) ||
    qualitative.test(s)
  )
    return
  return s
}

export function formatCell(name, value, unit = '', status = '') {
  name = cleanName(name)
  value = value.trim()
  if (!name || (status && !qualitative.test(status))) return
  if (qualitative.test(value) && !status) return name + ': ' + value
  if (!numeric.test(value) || /\d{10}/.test(value)) return
  if (unit && !readUnit(unit)) return
  return (
    name +
    ': ' +
    value.replace(/\s/g, '') +
    (unit ? ' ' + readUnit(unit) : '') +
    (status ? ' (' + status + ')' : '')
  )
}

function inlineResult(line) {
  // Unlabelled trailing ranges are discarded. Never accept a range as a result.
  const body = line
    .replace(/\s+(?:референ[ст]\S*|норма|интервал).*$/i, '')
    .replace(/\s+\(?\s*[<>≤≥]?\s*\d+(?:[.,]\d+)?\s*[-–]\s*\d+(?:[.,]\d+)?\s*\)?\s*$/, '')
    .trim()
  const candidates = []
  for (const hit of body.matchAll(resultPattern)) {
    const name = body.slice(0, hit.index).trim()
    const value = hit[1].trim()
    const rest = body.slice(hit.index + hit[0].length).trim()
    if (/\d[.,]\d|[<>]|[?[\]]/.test(name)) continue
    if (qualitative.test(value) && !rest) {
      if (!/\s\d+(?:[.,]\d+)?\s+\S+$/.test(name)) candidates.push(formatCell(name, value))
    } else if (numeric.test(value)) {
      const pair = rest.match(/^(.*?)\s*\(?((?:положительн|отрицательн)[а-я]+|positive|negative)\)?$/i)
      const unit = pair ? pair[1].trim() : rest
      if (
        !unit &&
        !pair &&
        !hit[0].startsWith(':') &&
        !/[:]|(?:ттг|индекс|мно|ph|глюкоза|гемоглобин|соэ|лейкоцит|ферритин|антител|срб|алт|аст|гематокрит)/i.test(
          name,
        )
      )
        continue
      candidates.push(formatCell(name, value, unit, pair?.[2]))
    }
  }
  const possible = candidates.filter(Boolean)
  if (possible.length === 1) return possible[0]
}

// A review item never goes into the clipboard.
export function labText(lines) {
  const entries = [],
    reviews = []
  let date
  for (const [index, line] of lines.entries()) {
    const next = studyDate(line)
    if (next) date = next
    if (heading.test(line) || (metadata.test(line) && !/референ|норма/i.test(line))) continue
    let body = line
    if (next && datePattern.test(line)) body = line.replace(datePattern, '').trim()
    if (!body || /^(?:наименование|показатель|тест|норма|референ|результат|ед\.|единиц)/i.test(body))
      continue
    const item = inlineResult(body)
    if (item) entries.push({ date, item })
    else if (/\[неразборчиво\]/i.test(body) || (!metadata.test(body) && /\p{L}.*\s[<>]?\d/u.test(body))) {
      const name = cleanName(body.split(/\[|\s[<>]?\d/)[0])
      reviews.push(name && name.length < 70 ? name : 'Строка ' + (index + 1))
    }
  }
  return { entries, reviews }
}

export function paragraphs(entries) {
  const byDate = new Map()
  for (const { date, item } of entries) {
    if (!byDate.has(date)) byDate.set(date, [])
    byDate.get(date).push(item)
  }
  return [...byDate]
    .map(([date, items]) => (date ? date + ': ' : '') + items.join(', ') + '.')
    .join('\n\n')
}

// PDFs and borderless OCR pages can already have positioned words.
// Read only named columns. A blank result stays blank even when a reference
// interval or a qualitative reference is present to its right.
export function positionedTable(lines) {
  if (
    lines.some((l) =>
      /^(?:консультация|приём|осмотр|заключение врача|экг|узи|рентген|кт |мрт )/i.test(l.text),
    )
  )
    return
  const header = lines.findIndex(
    (l) => /результат/i.test(l.raw || l.text) && /референ|норм[аы]|интервал/i.test(l.raw || l.text),
  )
  if (header < 0 || !lines[header].words?.length) return
  const fields = []
  for (const word of lines[header].words) {
    const field = /результат/i.test(word.text)
      ? 'result'
      : /референ|норм[аы]|интервал/i.test(word.text)
        ? 'ref'
        : /единиц|^ед[.]|измерен/i.test(word.text)
          ? 'unit'
          : null
    if (field && !fields.some((f) => f.field === field)) fields.push({ field, x: word.bbox.x0 })
  }
  if (!fields.some((f) => f.field === 'result') || !fields.some((f) => f.field === 'ref')) return
  fields.sort((a, b) => a.x - b.x)
  const gap = Math.min(...fields.slice(1).map((f, i) => f.x - fields[i].x))
  if (gap <= 0) return
  const entries = [],
    reviews = []
  let date
  const labels = lines
    .slice(0, header)
    .map((l) => studyDate(l.text))
    .filter(Boolean)
  if (new Set(labels).size === 1) date = labels[0]
  for (const [index, line] of lines.slice(header + 1).entries()) {
    if (/^(?:подпис|исполнитель|врач|печать)/i.test(line.text)) break
    const next = studyDate(line.text)
    if (next) {
      date = next
      continue
    }
    if (metadata.test(line.text) || !line.words?.length) continue
    const parts = { name: [], result: [], unit: [], ref: [] }
    for (const word of line.words) {
      const field = fields.findLast((f) => word.bbox.x0 >= f.x - gap * 0.26)?.field || 'name'
      parts[field].push(word)
    }
    const cell = (key) =>
      parts[key]
        .map((w) => w.text)
        .join(' ')
        .trim()
    const name = cleanName(cell('name'))
    if (!name || (!parts.ref.length && !parts.unit.length && !parts.result.length)) continue
    const value = cell('result')
    const dual = value.match(/^([<>≤≥]?\s*\d+(?:[.,]\d+)?)\s+\(?((?:положительн|отрицательн)[а-я]+)\)?$/i)
    const safe = [...parts.name, ...parts.result, ...parts.unit].every((w) => w.confidence >= 72)
    const item = safe && formatCell(name, dual?.[1] || value, cell('unit'), dual?.[2])
    if (item) entries.push({ date, item })
    else reviews.push({ name: safe ? name : 'Строка ' + (index + 1) })
  }
  return { entries, reviews }
}
