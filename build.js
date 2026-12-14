import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'

rmSync('dist', { recursive: true, force: true })
cpSync('src', 'dist', { recursive: true })
writeFileSync('dist/.nojekyll', '')
mkdirSync('dist/lib')
function asset(path, name = path.split('/').pop()) {
  cpSync('node_modules/' + path, 'dist/lib/' + name, { recursive: true })
}
for (const lang of ['rus', 'eng']) {
  asset(`@tesseract.js-data/${lang}/4.0.0_best_int/${lang}.traineddata.gz`)
}
for (const variant of ['', 'simd-']) asset(`tesseract.js-core/tesseract-core-${variant}lstm.wasm.js`)
for (const file of ['worker.min.js', 'worker.min.js.LICENSE.txt', 'tesseract.esm.min.js']) {
  asset('tesseract.js/dist/' + file)
}
for (const file of [
  'legacy/build/pdf.min.mjs',
  'legacy/build/pdf.worker.min.mjs',
  'cmaps',
  'wasm',
  'standard_fonts',
  'iccs',
]) {
  asset('pdfjs-dist/' + file)
}
for (const subset of ['latin', 'cyrillic']) {
  asset(`@fontsource-variable/manrope/files/manrope-${subset}-wght-normal.woff2`, subset + '.woff2')
}
asset('tesseract.js/LICENSE.md', 'Tesseract-LICENSE.txt')
asset('tesseract.js-core/LICENSE', 'Tesseract-core-LICENSE.txt')
asset('pdfjs-dist/LICENSE', 'PDFjs-LICENSE.txt')
asset('@fontsource-variable/manrope/LICENSE', 'Manrope-LICENSE.txt')
