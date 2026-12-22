// The two historical bundles retain their original test contracts.
if (process.argv.includes('--archive') || process.argv.includes('--contact'))
  await import('./archived_check.mjs')
else await import('./observation_check.mjs')
