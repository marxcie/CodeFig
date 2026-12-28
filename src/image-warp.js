/**
 * CodeFig image warp: resamples a bitmap through a projective map.
 *
 * The plugin sandbox has no canvas, so 3D transform asks the UI to decode an image, call `warp`
 * and encode the result. The matrix is built by the script, so everything it needs (camera,
 * placement, output box) stays in one place and this file only does the sampling.
 *
 * Exposed as `window.CodeFigImageWarp` in the UI and via `require` in the tests.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CodeFigImageWarp = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  /**
   * Samples `src` (RGBA, sw by sh) into a new ow by oh RGBA buffer. `m` is a row-major 3x3 matrix
   * that takes an output pixel centre to a point of the source scaled to 0..1. Pixels that land
   * outside the source stay transparent. Sampling is bilinear on premultiplied colour.
   */
  function warp(src, sw, sh, ow, oh, m) {
    var out = new Uint8ClampedArray(ow * oh * 4);
    for (var j = 0; j < oh; j++) {
      var y = j + 0.5;
      for (var i = 0; i < ow; i++) {
        var x = i + 0.5;
        var w = m[6] * x + m[7] * y + m[8];
        if (!(w > 0)) continue;
        var nx = (m[0] * x + m[1] * y + m[2]) / w;
        var ny = (m[3] * x + m[4] * y + m[5]) / w;
        if (nx < 0 || nx > 1 || ny < 0 || ny > 1) continue;

        var fx = nx * sw - 0.5;
        var fy = ny * sh - 0.5;
        var x0 = Math.floor(fx);
        var y0 = Math.floor(fy);
        var tx = fx - x0;
        var ty = fy - y0;
        var xa = Math.min(sw - 1, Math.max(0, x0));
        var xb = Math.min(sw - 1, Math.max(0, x0 + 1));
        var ya = Math.min(sh - 1, Math.max(0, y0));
        var yb = Math.min(sh - 1, Math.max(0, y0 + 1));

        var corners = [
          [(ya * sw + xa) * 4, (1 - tx) * (1 - ty)],
          [(ya * sw + xb) * 4, tx * (1 - ty)],
          [(yb * sw + xa) * 4, (1 - tx) * ty],
          [(yb * sw + xb) * 4, tx * ty]
        ];
        var r = 0;
        var g = 0;
        var b = 0;
        var a = 0;
        for (var k = 0; k < 4; k++) {
          var at = corners[k][0];
          var wt = corners[k][1] * (src[at + 3] / 255);
          r += src[at] * wt;
          g += src[at + 1] * wt;
          b += src[at + 2] * wt;
          a += wt;
        }
        var o = (j * ow + i) * 4;
        if (a > 0) {
          out[o] = r / a;
          out[o + 1] = g / a;
          out[o + 2] = b / a;
          out[o + 3] = a * 255;
        }
      }
    }
    return out;
  }

  return { warp: warp };
});
