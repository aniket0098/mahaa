const fs = require('fs');
let c = fs.readFileSync('c:\\mahaa\\src\\features\\feed\\demoIsolation.test.ts', 'utf8');
c = c.replace(
  '(/comments/\\$\\{\\w+\\})?`?/',
  '(\\/comments\\/\\$\\{\\w+\\})?`?/'
);
fs.writeFileSync('c:\\mahaa\\src\\features\\feed\\demoIsolation.test.ts', c, 'utf8');
console.log('Done');
