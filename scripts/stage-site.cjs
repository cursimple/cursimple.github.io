const fs = require('node:fs');
const path = require('node:path');
const { BUNDLED_STABLE } = require('../releases.js');
const { languages } = require('../i18n.js');

const root = path.resolve(__dirname, '..');
const target = path.resolve(process.argv[2] || '_site');
fs.mkdirSync(target);
fs.mkdirSync(path.join(target, 'release-notes'));
for (const name of ['index.html', 'main.js', 'i18n.js', 'releases.js', 'style.css', 'assets']) {
  fs.cpSync(path.join(root, name), path.join(target, name), { recursive: true });
}
for (const { tagName } of BUNDLED_STABLE) {
  for (const language of languages) {
    const suffix = language === 'zh-CN' ? '' : `.${language}`;
    const file = path.join('release-notes', `${tagName}${suffix}.md`);
    fs.copyFileSync(path.join(root, file), path.join(target, file));
  }
}
