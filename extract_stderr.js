const fs = require('fs');
const content = fs.readFileSync('c:\\mahaa\\buildenv_output.txt', 'utf8');
const idx = content.indexOf('STDERR');
if (idx !== -1) {
  console.log(content.substring(idx, idx + 1000));
} else {
  console.log('STDERR not found');
}