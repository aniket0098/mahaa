const { execSync } = require('child_process');
try {
  const result = execSync('npx vitest run src/config/buildEnv.test.ts --reporter=verbose', {
    cwd: 'c:\\mahaa',
    stdio: ['pipe', 'pipe']
  });
  console.log('STDOUT:', result.stdout.toString().substring(0, 2000));
} catch (e) {
  console.log('ERROR:', e.message);
  if (e.stdout) console.log('STDOUT:', e.stdout.toString().substring(0, 2000));
  if (e.stderr) console.log('STDERR:', e.stderr.toString().substring(0, 2000));
}