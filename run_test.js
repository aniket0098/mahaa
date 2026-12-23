const { execSync } = require('child_process');
const result = execSync('npx vitest run src/config/routeTree.test.ts --reporter=verbose', {
  cwd: 'c:\\mahaa',
  stdio: ['pipe', 'pipe']
});
console.log(result.stdout.toString());