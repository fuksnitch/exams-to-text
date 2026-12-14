import { labText, paragraphs } from './lab.js'
export const unclear = '[неразборчиво]'
export const titles = [
  'Лабораторные исследования',
  'Инструментальные и функциональные исследования',
  'Заключения врачей',
]

const date = /\d{1,4}[./-]\d{1,2}[./-]\d{2,4}/
const patientLabel =
  /(?:^|\s)(?:ф\.?\s*и\.?\s*о\.?(?:\s+пациента)?|пациент(?:ка)?(?=\s*[:=-]|$)|больн(?:ой|ая)(?=\s*[:=-]|$)|patient(?:\s+name)?(?=\s*[:=-]|$)|name|фамилия)(?:\s*[:.=-]\s*|\s+|$)/i
const birth = /(?:дата\s*рожд[а-яё.]*|д\s*\.?\s*р\.?(?=\s*[:\d])|родился|родилась|date of birth|dob)/i
const identity =
  /(?:id\s*(?:пациента|patient)|patient\s*id|код пациента|номер карты|№\s*карты)\s*[:#№-]?\s*([\wА-Яа-я-]+)/i
const privateField =
  /паспорт|пас[пn]орт|выдан|код подразделения|серия\s*(?:и|№|\d)|снилс|полис|уфмс|гу мвд|овд\s|серия и номер|номер паспорта|персональные данные|документ,? удостоверяющий|адрес|место рождения|(?:место|адрес|дата) регистрации|прожива|телефон|e-?mail|passport|address|загранпаспорт|кем выдан|подпись|отчество|^\s*(?:имя|возраст|пол|sex|age|медкарта|исполнитель|заведующий|заказ|номер заказа|штрихкод)\s*[:#№]|\b\d{2}\s?\d{2}\s?№?\s?\d{6}\b|[\w.-]+@[\w.-]+/i
const fullName =
  /(?<!\p{L})[А-ЯЁA-Z][а-яёa-z-]{1,30}\s+[А-ЯЁA-Z][а-яёa-z-]{1,30}\s+[А-ЯЁA-Z][а-яёa-z-]{1,30}(?!\p{L})/gu
const patronym =
  /(?<!\p{L})(?:[а-яё-]+\s+){1,2}[а-яё-]+(?:ович|евич|ьевич|овна|евна|ьевна|инична|оглы|кызы)(?!\p{L})/giu
const initials =
  /(?:[А-ЯЁA-Z][а-яёА-ЯЁa-zA-Z-]+\s+[А-ЯЁA-Z]\.?\s*[А-ЯЁA-Z]\.|[А-ЯЁA-Z]\.\s*[А-ЯЁA-Z]\.\s*[А-ЯЁA-Z][а-яёА-ЯЁa-zA-Z-]+)/gu
const nameOnly = /^[А-ЯЁA-Z][а-яёa-z-]+(?:\s+[А-ЯЁA-Z][а-яёa-z-]+){1,2}$/
const examDate =
  /(?:дата\s+(?:исследования|при[её]ма|осмотра|сдачи|выполнения|взятия|забора|анализа|консультации)|exam date|collection date)\s*:?\s*\d{1,4}[./-]\d{1,2}[./-]\d{2,4}/gi
const method =
  /(?<!\p{L})(?:экг|э[хx]о[- ]?кг|узи|уздг|кт|мскт|мрт|эгдс|фгдс|ээг|рг|ecg|ekg|ct|mri|ultrasound)(?!\p{L})|рентген|электрокардио|эхокардио|ультразвук|томограф|спирометр|холтер|флюорограф|эндоскопи|дуплексн|маммограф|функциональные исследования/iu
const expert =
  /(?:заключение|при[её]м|осмотр|консультация)\s+(?:врача|специалиста|доктора)|(?:^|[\s-])(?:кардиолог|невролог|невропатолог|терапевт|эндокринолог|педиатр|хирург|онколог|гинеколог|уролог|дерматолог|офтальмолог|отоларинголог|гастроэнтеролог|гематолог|травматолог|ортопед|пульмонолог|инфекционист|ревматолог|нефролог|психиатр|аллерголог|иммунолог|оториноларинголог|стоматолог|cardiologist|neurologist|physician|consultation)(?:а|ом)?(?!\p{L})/iu
const lab =
  /лабораторн|анализ\s+(?:крови|мочи|кала)|биохими|гематологи|референ[ст]|гемоглобин|глюкоза|холестерин|лейкоцит|эритроцит|тромбоцит|креатинин|билирубин|ферритин|г\/л|м[ек]?моль|м[к]?г\/|ед\/|антител|отрицательно|положительно|пцр|оак|оам|ттг|соэ|glucose|blood|laboratory|hemoglobin|mmol|mg\/|negative|positive/i

function category(s) {
  if (/^(?:рекоменд|показан|по данным|план|направ|анамнез|диагноз)/i.test(s)) return
  if (expert.test(s)) return 2
  if (method.test(s)) return 1
  if (lab.test(s)) return 0
}

const signature =
  /^(?:врач|доктор|лечащий врач|специалист|выполнил[а]?|проверил[а]?|doctor)(?=[\s:.-]|$)\s*[:.-]?\s*/i
const birthSuffix = /(\d{1,2}[./-]\d{1,2}[./-]\d{2,4})\s*г\.?\s*р\./i
const broken = /\S*[\uFFFD?]{2,}\S*|\S*\uFFFD\S*|\S*\d\S*\?\S*|\?[\d,.]+|(?<!\S)\?(?=\s|$)/g

function nameKey(s) {
  const words = s
    .toLowerCase()
    .replaceAll('ё', 'е')
    .split(/[,;(\d]|дата|паспорт|пол:|dob/)[0]
    .match(/[а-яa-z-]+/g)
  if (!words || words[0].length < 2) return ''
  return words.slice(0, 3).join(' ')
}

// Use original lines for local identity checks. Keep their keys out of the text.
function clean(lines, ids) {
  const result = []
  let nextName = false
  for (let { text, raw = text } of lines) {
    raw = raw.trim()
    if (!raw) continue
    const label =
      raw.match(patientLabel) ||
      raw.match(/^(?:[Пп]ациент(?:ка)?|ПАЦИЕНТ(?:КА)?|[Бб]ольн(?:ой|ая)|[Pp]atient)\s+(?=[А-ЯЁA-Z])/u)
    const dob = raw.match(birth)
    const birthDate = dob ? raw.slice(dob.index).match(date)?.[0] : raw.match(birthSuffix)?.[1]
    const id = raw.match(identity)
    if (id) ids.id.add(id[1].toLowerCase())
    if (birthDate) ids.birth.add(birthDate.replace(/[./-]/g, '.'))
    const fields = text.match(examDate) || []
    const name = label ? raw.slice(label.index + label[0].length) : raw
    const standalone =
      category(raw) == null &&
      !signature.test(raw) &&
      (nameOnly.test(raw) || raw.match(patronym)?.[0] === raw || raw.match(initials)?.[0] === raw)
    const isName = label || standalone || (nextName && !date.test(raw) && category(raw) == null)
    nextName = !!label && !name.trim()
    if (isName && !id && (!standalone || label || !result.some((s) => category(s) != null))) {
      const key = nameKey(name)
      if (key) ids.name.add(key)
    }
    if (isName || dob || birthDate || id || privateField.test(raw)) {
      result.push(...fields)
      continue
    }
    if (signature.test(raw)) {
      const specialty = text.match(expert)?.[0].trim()
      const conclusion = text.match(/(?:заключение|рекомендации)\s*:.+/i)?.[0]
      const visit = text.match(date)?.[0]
      if (specialty) result.push(specialty)
      if (fields.length) result.push(...fields)
      else if (visit) result.push(visit)
      if (conclusion)
        result.push(conclusion.replace(fullName, '').replace(patronym, '').replace(initials, ''))
      continue
    }
    text = text
      .replace(fullName, (part) => (category(part) == null ? '' : part))
      .replace(patronym, '')
      .replace(initials, '')
      .replace(broken, unclear)
      .replace(/\s+/g, ' ')
      .trim()
    if (/^(показатель|исследование|тест|наименование|параметр).*результат.*(?:ед|рефер|норм)/i.test(text))
      continue
    if (text && !/^(?:стр(?:аница)?\.?\s*)?\d+\s*(?:из|\/)\s*\d+$/i.test(text)) result.push(text)
  }
  return result
}

function splitSections(lines, previous) {
  const groups = []
  let type,
    chunk = []
  const flush = () => {
    if (chunk.length) groups.push({ type: type ?? previous ?? 2, text: chunk.join('\n') })
    chunk = []
  }
  for (const line of lines) {
    const kind = category(line)
    const newReport =
      /^(?:дата (?:исследования|при[её]ма|осмотра)|\d{1,4}[./-]\d{1,2}[./-]\d{2,4})/i.test(line)
    if (type != null && newReport && chunk.some((x) => date.test(x))) {
      flush()
      previous = type
      type = undefined
    }
    if (kind != null && kind !== type) {
      if (type == null) type = kind
      else if (
        /^(?:заключение (?:врача|специалиста)|консультация|осмотр|лабораторные|инструментальные|(?:общий|биохимический) анализ|экг|узи|мрт|кт|рентген|электрокардиогра)(?:\s|:|$)/i.test(
          line,
        ) ||
        newReport ||
        (expert.test(line) && line.length < 40)
      ) {
        flush()
        type = kind
      }
    }
    chunk.push(line)
  }
  flush()
  return groups
}

export function assemble(documents, { allowMixed = false } = {}) {
  const ids = { name: new Set(), birth: new Set(), id: new Set() }
  const sections = titles.map(() => [])
  const pages = [],
    warnings = []
  for (const doc of documents) {
    let previous
    const dated = new Map()
    for (const page of doc.pages) {
      const ref = { file: doc.file, number: page.number, preview: page.preview, source: page.source }
      const lines = clean(page.lines, ids)
      if (!lines.length) lines.push(unclear)
      const groups = page.table ? [{ type: 0 }] : splitSections(lines, previous)
      ref.markers = []
      ref.review = false
      for (const group of groups) {
        if (group.type !== 0) {
          sections[group.type].push({ page: ref, text: group.text })
          if (group.text.includes(unclear)) {
            ref.review = true
            warnings.push({ ...ref, message: 'Есть неразборчивый текст. Сверьте с оригиналом.' })
          }
          continue
        }
        const { entries, reviews } = page.table || labText(group.text.split('\n'))
        for (const entry of entries) {
          const key = entry.date || ref
          if (!dated.has(key)) {
            const paragraph = { page: ref, entries: [], sources: new Set() }
            dated.set(key, paragraph)
            sections[0].push(paragraph)
          }
          const paragraph = dated.get(key)
          paragraph.sources.add(ref)
          paragraph.entries.push(entry)
        }
        if (!entries.length || reviews.length) {
          ref.review = true
          if (!entries.length)
            warnings.push({
              ...ref,
              message: 'Не удалось надёжно прочитать анализы. Снимите таблицу ближе, в фокусе.',
            })
          for (const row of reviews)
            warnings.push({ ...ref, y: row.y, message: 'Сверить: ' + (row.name || row) })
        }
      }
      previous = groups.at(-1)?.type
      pages.push(ref)
      if (groups[0]?.type === 2 && !lines.some((x) => category(x) != null)) {
        warnings.push({ ...ref, message: 'Раздел не определён. Проверьте текст в заключениях врачей.' })
      }
    }
    warnings.push(...doc.warnings)
  }
  const mixed = Object.values(ids).some((set) => set.size > 1)
  if (mixed)
    warnings.unshift({
      message:
        'Возможно, документы относятся к разным пациентам. Проверьте оригиналы и уберите лишние файлы.',
    })
  let offset = 0
  const blocks = sections.map((items, i) => {
    if (!items.length || (mixed && !allowMixed)) return ''
    let block = titles[i]
    for (const item of items) {
      const { page } = item
      const text = item.entries ? paragraphs(item.entries) : item.text
      const start = offset + block.length + 2
      for (const source of item.sources || [page]) source.start ??= start
      for (const hit of text.matchAll(/\[неразборчиво\]/g)) page.markers.push(start + hit.index)
      block += '\n\n' + text
    }
    offset += block.length + 2
    return block
  })
  return { blocks, text: blocks.filter(Boolean).join('\n\n'), pages, warnings, mixed }
}
