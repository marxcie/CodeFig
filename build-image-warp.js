const fs = require('fs');
const path = require('path');
const { escapeScriptContent } = require('./build-utils.js');

const BLOCK_RE = /<script id="image-warp-js">[\s\S]*?<\/script>/;

/**
 * Inline src/image-warp.js into HTML content (string).
 * Does NOT write to src - used by build to produce dist/ui.html only.
 *
 * The UI reaches it through the CodeFigImageWarp global when 3D transform asks for a warped bitmap.
 * @param {string} htmlContent - Full HTML from src/ui.html
 * @returns {string} HTML with the warp inlined
 */
function inlineImageWarp(htmlContent) {
  const source = fs.readFileSync(path.join(__dirname, 'src', 'image-warp.js'), 'utf8').trim();

  if (!BLOCK_RE.test(htmlContent)) {
    throw new Error('image-warp-js block not found in src/ui.html');
  }

  return htmlContent.replace(
    BLOCK_RE,
    () => '<script id="image-warp-js">\n' + escapeScriptContent(source) + '\n</script>'
  );
}

module.exports = { inlineImageWarp };
