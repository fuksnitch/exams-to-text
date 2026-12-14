import test from 'node:test'
import assert from 'node:assert/strict'
import { labText, paragraphs, positionedTable, formatCell, studyDate } from '../src/lab.js'
import { assemble } from '../src/assemble.js'

test('Preserve units, signs and dual results. Drop service lines and ranges', () => {
  const result = labText([
    'Клиника 7',
    'Номер образца: 123456',
    'Дата/время взятия материала: 06/05/2024 13:25',
    'Дата доставки материала: 08/05/2024',
    'Дата выдачи: 09/05/2024',
    'Глюкоза <4,00 ммоль/л (3,2-6,0)',
    'HBsAg 0,20 S/CO отрицательный',
    'RPR: положительный',
    'Ферритин >110.0 нг/мл',
    'Подпись: Проверкин А. Б.',
  ])
  assert.equal(
    paragraphs(result.entries),
    '06.05.2024: Глюкоза: <4,00 ммоль/л, HBsAg: 0,20 S/CO (отрицательный), RPR: положительный, Ферритин: >110.0 нг/мл.',
  )
  assert.deepEqual(result.reviews, [])
})

test('Do not substitute administrative dates or infer status', () => {
  for (const text of [
    'Дата выдачи: 08.05.2024',
    'Дата доставки: 08/05/2024',
    'Дата: 08.05.2024',
    'Дата рождения: 12.05.1995',
    'Дата забора: 31.02.2025',
  ])
    assert.equal(studyDate(text), undefined)
  assert.equal(studyDate('Дата исследования: 02.10.2024'), '02.10.2024')
  assert.equal(formatCell('Анти-HCV', '0,010', 'S/CO'), 'Анти-HCV: 0,010 S/CO')
  assert.equal(formatCell('Азот', '0 - 1.2', 'г/л'), undefined)
})

test('Match by position even when reference precedes unit or result is empty', () => {
  const row = (...cells) => ({
    text: cells.join(' '),
    words: cells
      .map((text, i) => ({ text, bbox: { x0: i * 100 }, confidence: 98 }))
      .filter((w) => w.text),
  })
  const lines = [
    row('Дата исследования: 23.05.2024'),
    row('Тест', 'Результат', 'Норма', 'Ед. изм.'),
    row('Белок', '70,00', '60-82', 'г/л'),
    row('Хлориды', '', '102', 'ммоль/л'),
    row('Кальций', '2.30', '2.1-2.6', 'ммоль/л'),
    row('Реакция', 'положительный', 'отрицательный'),
    row('Индекс', '<0,02 отрицательный', '<1', 'S/CO'),
  ]
  lines[4].words[1].confidence = 30
  const { entries, reviews } = positionedTable(lines)
  assert.equal(
    paragraphs(entries),
    '23.05.2024: Белок: 70,00 г/л, Реакция: положительный, Индекс: <0,02 S/CO (отрицательный).',
  )
  assert.equal(reviews.length, 2)
})

test('Keep review rows out of clipboard and link to correct page', () => {
  const result = assemble([
    {
      file: 'example',
      warnings: [],
      pages: [
        { number: 1, preview: 'blob:one', lines: [{ text: 'Глюкоза 5,1 ммоль/л' }] },
        { number: 2, preview: 'blob:two', lines: [{ text: 'Гемоглобин ??? г/л' }] },
      ],
    },
  ])
  assert.equal(result.text, 'Лабораторные исследования\n\nГлюкоза: 5,1 ммоль/л.')
  assert.equal(result.warnings.at(-1).preview, 'blob:two')
  assert.match(result.warnings.at(-1).message, /Гемоглобин/)
})
