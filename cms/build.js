'use strict';

const fs = require('fs');
const path = require('path');
const { render } = require('./render');

const args = process.argv.slice(2);
const root = path.join(__dirname, '..');
const dataPath = args.find((a) => !a.startsWith('--')) || path.join(root, 'data', 'content.json');
const check = args.includes('--check');

const content = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
const html = render(content);

if (check) {
    const current = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    if (current === html) {
        console.log('index.html is up to date.');
        process.exit(0);
    }
    console.error('index.html is out of date. Run: node cms/build.js');
    process.exitCode = 1;
    process.exit();
}

fs.writeFileSync(path.join(root, 'index.html'), html);
console.log(`Wrote index.html (${html.length} bytes) from ${path.relative(root, dataPath)}`);
