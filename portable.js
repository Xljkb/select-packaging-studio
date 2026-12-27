// Bundle local modules as separate ES modules to preserve their scope and shared imports.
const bytes = name => Uint8Array.from(atob(files[name]), c => c.charCodeAt(0))
const source = name => new TextDecoder().decode(bytes(name))
const asURL = (content, type='text/javascript') => URL.createObjectURL(new Blob([content], {type}))
const modules = new Map()
function loadModule(name) {
  if (!modules.has(name)) {
    const code = source(name).replace(/(from\s+['"])\.\/([\w-]+\.js)(?:\?[^'"]*)?(['"])/g,
      (_, prefix, dependency, quote) => prefix + loadModule(dependency) + quote)
    modules.set(name, asURL(code))
  }
  return modules.get(name)
}
const images = Object.fromEntries(Object.keys(files).filter(name => name.endsWith('.svg'))
  .map(name => [name, 'data:image/svg+xml;base64,' + files[name]]))
const pdfAssets = {}
for (const name in files) {
  if (/^pdf\/(iccs|wasm|standard_fonts)\//.test(name)) {
    pdfAssets[name] = asURL(bytes(name), name.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream')
  }
}
// PDF.js uses synchronous XHR for ICC profiles and the colour engine inside its worker.
// Resolve only the embedded assets, without changing the page's network APIs.
const workerPrelude = `
const localPdfAssets = ${JSON.stringify(pdfAssets)}
class XMLHttpRequest extends globalThis.XMLHttpRequest {
  open(method, url, ...rest) { super.open(method, localPdfAssets[url] ?? url, ...rest) }
}
const fetch = (url, opts) => globalThis.fetch(localPdfAssets[url] ?? url, opts)
`
globalThis.selectStudioBundle = {
  images,
  pdfModule: asURL(bytes('pdf/pdf.min.mjs')),
  pdfWorker: asURL([workerPrelude, source('pdf/pdf.worker.min.mjs')].join('\n')),
  pdfOptions: {useWorkerFetch:true,standardFontDataUrl:'pdf/standard_fonts/',wasmUrl:'pdf/wasm/',iccUrl:'pdf/iccs/'}
}
import(loadModule('app.js')).catch(error => {
  globalThis.studioUpdates?.fail()
  document.getElementById('loading').textContent = 'Не удалось запустить студию. Откройте README.md и выберите запуск через Node.js.'
  console.error(error)
})
