// The contact sheets, by name: `npm run sheet -- <name>`. Every file here gives some; a cell is a place seen from somewhere, or a row of plants or rocks.
const fs = require('node:fs'), path = require('node:path');
for (const f of fs.readdirSync(__dirname).sort()) if (f.endsWith('.cjs') && f !== 'index.cjs') for (const [name, sheet] of Object.entries(require(path.join(__dirname, f)))) {
  if (module.exports[name]) throw new Error(`two sheets are called "${name}"`);
  module.exports[name] = sheet;
}
