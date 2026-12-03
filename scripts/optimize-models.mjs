// Re-creates the compressed GLBs in public/models from the raw source models.
// usage: npm run optimize-models -- path/to/raw/*.glb
import { execFileSync } from 'node:child_process';
import path from 'node:path';
for (const src of process.argv.slice(2)) {
  const out = path.join('public/models', path.basename(src).replace(/\s+/g, '-').toLowerCase());
  execFileSync('npx', ['gltf-transform', 'optimize', src, out, '--texture-compress', 'webp',
    '--texture-size', '1024', '--compress', 'meshopt', '--simplify', 'false'], { stdio: 'inherit' });
}
