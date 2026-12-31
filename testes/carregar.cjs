const { readFileSync } = require('node:fs')
const { join } = require('node:path')

module.exports = (files, names) => {
  const source = files.map((file) => readFileSync(join(__dirname, '..', 'www', file), 'utf8')).join('\n')
  return new Function(`${source}\nreturn { ${names.join(', ')} }`)()
}
