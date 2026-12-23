const { execSync } = require('child_process');
try {
  const result = execSync('npx vitest run --reporter=verbose', {
    cwd: 'c:\\mahaa',
    stdio: ['pipe', 'pipe']
  });
  console.log('STDOUT:', result.stdout.toString());
} catch (e) {
  console.log('STDOUT:', e.stdout?.toString());
  console.log('STDERR:', e.stderr?.toString());
}