// Historical test contracts are invoked explicitly. The default checks the
// actual integrated home page against its own frame references.
if (process.argv.includes('--archive') || process.argv.includes('--contact'))
  await import('./archived_check.mjs')
else if (process.argv.slice(2).some((x) => ['--optic', '--preview', '--labella', '--senses'].includes(x)))
  await import('./observation_check.mjs')
else await import('../integrated/worker-check.mjs')
