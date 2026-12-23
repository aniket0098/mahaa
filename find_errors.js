const fs = require('fs');
const content = fs.readFileSync('c:\\mahaa\\buildenv_output.txt', 'utf8');
const lines = content.split('\n');
const results = [];
for (let i = 0; i < lines.length; i++) {
  if (lines[i].includes('ERROR') || lines[i].includes('Error') || lines[i].includes('failed') || lines[i].includes('FAIL')) {
    results.push(`Line ${i+1}: ${lines[i]}`);
  }
}
require('fs').writeFileSync('c:\\mahaa\\errors_found.txt', results.join('\n'));
console.log('Found ' + results.length + ' matching lines');