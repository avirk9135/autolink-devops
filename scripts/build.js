// Builds the deployable site in dist/: copies app/, minifies JS and CSS.
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import CleanCSS from 'clean-css';
import { minify } from 'terser';

rmSync('dist', { recursive: true, force: true });
cpSync('app', 'dist', { recursive: true });

const source = readFileSync('app/app.js', 'utf8');
const js = await minify(source); // top-level names are kept for inline handlers
writeFileSync('dist/app.js', js.code);

const cssSource = readFileSync('app/style.css', 'utf8');
const css = new CleanCSS().minify(cssSource);
if (css.errors.length > 0) {
  throw new Error(css.errors.join('\n'));
}
writeFileSync('dist/style.css', css.styles);

console.log(`app.js    ${source.length} -> ${js.code.length} chars`);
console.log(`style.css ${cssSource.length} -> ${css.styles.length} chars`);
