import test from 'node:test'
import assert from 'node:assert/strict'
import { assemble, unclear } from '../src/assemble.js'
import { textRows, ocrRows } from '../src/recognize.js'

function doc(...texts) {
  return {
    file: 'test',
    warnings: [],
    pages: texts.map((s, i) => ({
      number: i + 1,
      preview: 'blob:example' + i,
      lines: s.split('\n').map((text) => ({ text })),
    })),
  }
}

test('Preserve dates and values, drop reference intervals', () => {
  const a = '12.05.2026\nОбщий анализ крови\nГемоглобин 131 г/л (120-140)'
  const b = '13.05.2026\nГемоглобин 132 г/л\nСРБ <0,3 мг/л\nТТГ >4.8\nПЦР отрицательно'
  const { blocks } = assemble([doc(a + '\n' + b)])
  assert.equal(
    blocks[0],
    'Лабораторные исследования\n\n12.05.2026: Гемоглобин: 131 г/л.\n\n13.05.2026: Гемоглобин: 132 г/л, СРБ: <0,3 мг/л, ТТГ: >4.8, ПЦР: отрицательно.',
  )
  assert.deepEqual(blocks.slice(1), ['', ''])
})

test('Separate reports and keep caveats on a single page', () => {
  const { blocks } = assemble([
    doc(
      'Глюкоза 4,7 ммоль/л\nЭКГ 22.02.2026\nЧСС 73\nЗаключение: синусовый ритм.\nКонсультация невролога\nНе исключено при нагрузке. Рекомендована ЭКГ.',
    ),
  ])
  assert.match(blocks[0], /Глюкоза: 4,7/)
  assert.match(blocks[1], /ЭКГ 22.02.2026\nЧСС 73\nЗаключение: синусовый ритм\./)
  assert.match(blocks[2], /невролога\nНе исключено при нагрузке. Рекомендована ЭКГ./)
})

test('Personal data, signatures and names on following lines', () => {
  const { text } = assemble([
    doc(
      'Ф.И.О.:\nОБРАЗЦОВ МАКЕТ\nДата рождения 01.02.1980\nПаспорт: 00 00 123456\nВыдан УФМС\nВрач: кардиолог Тестов И. А.\nЗаключение: требуется контроль.\nМодель А. А.',
    ),
  ])
  assert.doesNotMatch(text, /ОБРАЗЦОВ|МАКЕТ|Тестов|Модель|1980|123456|УФМС/)
  assert.match(text, /кардиолог\nЗаключение: требуется контроль./)
})

test('Mixed patient warning and removal', () => {
  for (const [one, two] of [
    ['ФИО: Тестов Адам', 'ФИО: Тестов Антон'],
    ['Дата рождения 01.02.1990', 'Дата рождения 02.02.1990'],
    ['ID пациента: 876', 'ID пациента: 877'],
    [
      'Пациент: Образцов Макет, дата рождения 01.01.1990',
      'Пациент: Тестов Макет, дата рождения 01.01.1990',
    ],
  ]) {
    const docs = [doc(one + '\nЭКГ'), doc(two + '\nУЗИ')]
    const result = assemble(docs)
    assert(result.mixed)
    assert.equal(result.text, '')
    assert.equal(result.pages.length, 2)
    assert.match(assemble(docs, { allowMixed: true }).text, /ЭКГ\n\nУЗИ/)
    assert.ok(!assemble(docs.slice(0, 1)).mixed)
  }
})

test('Preserve references to uncertain pages and avoid invented values', () => {
  const result = assemble([doc('УЗИ\nРазмер 1? мм', 'Заключение: данных недостаточно.')])
  assert.equal(result.pages[0].preview, 'blob:example0')
  assert(result.pages[0].review)
  assert(result.blocks[1].includes(unclear))
  assert(result.blocks[1].includes('данных недостаточно'))
  const words = [
    { text: 'Калий', confidence: 91 },
    { text: '1,0', confidence: 18 },
  ]
  assert.equal(
    ocrRows([{ paragraphs: [{ lines: [{ text: 'Калий 1,0', words }] }] }])[0].text,
    'Калий ' + unclear,
  )
})

test('PDF glyphs and columns sorted by coordinates', () => {
  const part = (str, x, y, width = 5) => ({ str, transform: [1, 0, 0, 1, x, y], width, height: 10 })
  const rows = textRows([
    part('5', 70, 20),
    part('г/л', 100, 19),
    part('Калий', 4, 21, 30),
    part('<', 60, 20),
    part('0,', 65, 20),
    part('Анализ', 4, 40),
  ])
  assert.deepEqual(rows, [{ text: 'Анализ' }, { text: 'Калий <0,5 г/л' }])
})

test('Preserve date and caveats in specialist report', () => {
  const { blocks } = assemble([
    doc('Врач-кардиолог Тестов А. А. 14.06.2026\nКартина не типична. Пациент не исключает повторение.'),
  ])
  assert.match(blocks[2], /кардиолог\n14.06.2026\nКартина не типична. Пациент не исключает повторение./)
  assert.doesNotMatch(blocks[2], /Тестов/)
})

test('Duplicate uncertain fragments point to separate pages', () => {
  const { pages, text } = assemble([doc('УЗИ ???', 'УЗИ ???')])
  assert.equal(pages[0].markers[0], text.indexOf(unclear))
  assert.equal(pages[1].markers[0], text.lastIndexOf(unclear))
  assert.notEqual(pages[0].markers[0], pages[1].markers[0])
})
