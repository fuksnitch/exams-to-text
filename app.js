import { recognize, release } from './recognize.js'
import { assemble, unclear } from './assemble.js'

const $ = (id) => document.getElementById(id)
const output = $('output')
let anchors = [],
  previousText = ''
let docs = [],
  running,
  dirty = false,
  blocked = false,
  noticeTimer

function notice(message = '') {
  clearTimeout(noticeTimer)
  $('notice').textContent = message
  noticeTimer = setTimeout(() => ($('notice').textContent = ''), 4500)
}

function update() {
  const n = output.value.length
  const unit = { one: 'символ', few: 'символа', many: 'символов' }[new Intl.PluralRules('ru').select(n)]
  $('count').textContent = n + ' ' + unit
  $('clear').disabled = !running && !docs.length && !n
  $('copy').disabled = $('share').disabled = !!running || !output.value.trim() || blocked
  $('share').hidden =
    !navigator.share || (!!navigator.canShare && !navigator.canShare({ text: output.value || 'Текст' }))
  output.readOnly = !!running || blocked
  $('add').hidden = !!running
  $('progress').hidden = !running
  $('drop').classList.toggle('compact', !!docs.length)
  $('sources').inert = $('alerts').inert = !!running
}

function button(parent, text, handler, label) {
  const el = document.createElement('button')
  el.textContent = text
  el.onclick = handler
  if (label) el.setAttribute('aria-label', label)
  parent.append(el)
  return el
}

function view(page, y) {
  const image = $('original')
  image.src = page.preview
  image.classList.remove('big')
  $('pageTitle').textContent = page.file.name + ' · Стр. ' + page.number
  $('zoom').textContent = 'Увеличить'
  $('zoom').onclick = () => {
    $('zoom').textContent = image.classList.toggle('big') ? 'Уместить' : 'Увеличить'
  }
  $('jump').hidden = blocked
  $('jump').onclick = () => {
    $('viewer').close()
    const text = output.value
    const start = page.markers[0] ?? page.start ?? output.value.length
    const end = start + (page.markers.length ? unclear.length : 0)
    output.focus()
    output.setSelectionRange(start, end)
    const measure = output.cloneNode()
    measure.removeAttribute('id')
    measure.value = text.slice(0, start) + '|'
    measure.style.cssText =
      'position:absolute;visibility:hidden;height:1px;min-height:0;width:' + output.clientWidth + 'px'
    document.body.append(measure)
    output.scrollTop = Math.max(0, measure.scrollHeight - output.clientHeight / 2 - 45)
    measure.remove()
  }
  $('viewer').showModal()
  image.parentElement.scrollTo(0, 0)
  if (y) {
    image.classList.add('big')
    $('zoom').textContent = 'Уместить'
    image
      .decode()
      .then(() => {
        if (image.src !== page.preview) return
        const area = image.parentElement
        area.scrollTo(0, Math.max(0, y * image.height - area.clientHeight / 2))
      })
      .catch(() => {})
  }
}

function confirmChange() {
  return (
    !dirty || confirm('При изменении списка файлов текст будет собран заново. Заменить ручные правки?')
  )
}

function render(result = assemble(docs)) {
  dirty = false
  blocked = result.mixed && !result.text
  output.value = result.text
  output.scrollTop = 0
  const alerts = $('alerts')
  alerts.replaceChildren()
  $('sources').replaceChildren()
  for (const { file, number, message, y } of result.warnings) {
    if (!file && !blocked) continue
    const source = result.pages.find((page) => page.file === file && page.number === number)
    if (source && source.review && source.markers.length === 0) {
      button(alerts, [file.name, 'стр. ' + number, message].join(' · '), () => view(source, y))
      continue
    }
    const p = document.createElement('p')
    p.textContent = [file?.name, number && 'стр. ' + number, message].filter(Boolean).join(' · ')
    alerts.append(p)
  }
  if (blocked)
    button(alerts, 'Это один пациент, собрать текст', () => render(assemble(docs, { allowMixed: true })))
  anchors = result.pages
  previousText = result.text
  for (const doc of docs) {
    const row = document.createElement('div')
    row.className = 'source'
    const name = document.createElement('strong')
    name.textContent = doc.file.name
    const list = document.createElement('div')
    row.append(name, list)
    for (const page of result.pages.filter((p) => p.file === doc.file)) {
      const text = (page.review ? 'Сверить' : 'Открыть') + ' стр. ' + page.number
      const link = button(list, text, () => view(page), text + ' · ' + doc.file.name)
      if (page.review) link.className = 'review'
    }
    button(
      row,
      '×',
      () => {
        if (!confirmChange()) return
        release([doc])
        docs = docs.filter((d) => d !== doc)
        render()
      },
      'Убрать ' + doc.file.name,
    ).className = 'remove'
    $('sources').append(row)
  }
  notice()
  update()
}

async function add(files) {
  if (running || !files.length || !confirmChange()) return
  const controller = (running = new AbortController())
  update()
  try {
    const batch = await recognize(files, {
      signal: controller.signal,
      onProgress({ index, count, number, total, file, stage, fraction }) {
        if (controller.signal.aborted) return
        $('stage').textContent =
          stage + ' · Файл ' + index + ' из ' + count + ' · Стр. ' + number + ' из ' + total
        $('progress').querySelector('progress').value =
          (index - 1 + (number - 1 + fraction) / total) / count
        $('filename').textContent = file.name
      },
    })
    if (controller.signal.aborted) return release(batch.documents)
    docs.push(...batch.documents)
    render()
  } catch {
    if (!controller.signal.aborted)
      $('alerts').textContent = 'Не удалось обработать документы. Попробуйте добавить их по одному.'
  } finally {
    if (controller === running) {
      running = null
      $('filename').textContent = ''
      update()
    }
  }
}

function clear() {
  running?.abort()
  running = null
  $('viewer').close()
  $('original').removeAttribute('src')
  $('pageTitle').textContent = $('filename').textContent = ''
  $('jump').onclick = null
  $('pick').value = ''
  release(docs)
  docs = []
  render()
}

$('viewer').onclose = () => {
  $('original').removeAttribute('src')
  $('pageTitle').textContent = ''
  $('jump').onclick = null
}
$('privacy').onclick = () => $('about').showModal()
for (const el of document.querySelectorAll('.close')) el.onclick = () => el.closest('dialog').close()
$('add').onclick = () => $('pick').click()
$('pick').onchange = (e) => {
  add([...e.target.files])
  e.target.value = ''
}
window.ondragover = (e) => {
  e.preventDefault()
  $('drop').classList.add('active')
}
window.ondragleave = () => $('drop').classList.remove('active')
window.ondrop = (e) => {
  e.preventDefault()
  window.ondragleave()
  add([...e.dataTransfer.files])
}
$('clear').onclick = clear
window.addEventListener('pagehide', clear)
// Track page ranges through edits, including repeated identical OCR fragments.
output.oninput = () => {
  const next = output.value
  let left = 0,
    right = previousText.length
  const delta = next.length - previousText.length
  while (left < right && next[left] === previousText[left]) left++
  while (right > left && right + delta > left && next[right + delta - 1] === previousText[right - 1])
    right--
  const move = (pos) => (pos < left ? pos : pos >= right ? pos + delta : left)
  for (const page of anchors) {
    if (page.start != null) page.start = move(page.start)
    page.markers = page.markers.map(move).filter((pos) => next.startsWith(unclear, pos))
  }
  previousText = next
  dirty = true
  notice()
  update()
}
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText(output.value)
    notice('Скопировано')
  } catch {
    output.focus()
    output.select()
    notice(document.execCommand('copy') ? 'Скопировано' : 'Выберите «Скопировать» в меню выделения.')
  }
}
$('share').onclick = async () => {
  try {
    await navigator.share({ text: output.value })
  } catch (e) {
    if (e.name !== 'AbortError') notice('Меню недоступно. Скопируйте текст.')
  }
}
update()
