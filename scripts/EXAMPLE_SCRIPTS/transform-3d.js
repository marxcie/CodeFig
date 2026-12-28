// 3D transform
// @DOC_START
// # Rotates selected shapes in 3D and redraws them as flat vector outlines with true perspective
//
// ## Overview
//
// Figma only transforms layers in 2D, so this script converts each selected shape to a vector and
// moves its points through a 3D rotation and a perspective camera. The result is a normal vector
// layer you can edit. Rounded corners and curves stay smooth, and strokes stay strokes.
//
// The selected layers are replaced in place. Use undo to go back.
//
// ### Copies
//
// Copies adds that many extra duplicates of the whole selection. The original stays as the first
// one, so 4 copies gives five in total. Each copy moves along a direction by a distance, and
// turns by its own rotation, around its own pivot.
//
// Distance, Angle, Scale and the three rotations accept a formula in `i`, the copy number. The original
// is 0, the first copy is 1, and so on. Use `+`, `-`, `*`, `/`, `^` and parentheses. A plain number
// stays the same for every copy, and a number next to `i` multiplies, so `20i` means `20 * i`.
//
// | Entry | Values for the first four shapes |
// | --- | --- |
// | `120` | 120, 120, 120, 120 |
// | `90 + 5 * i` | 90, 95, 100, 105 |
// | `120 * 2 ^ i` | 120, 240, 480, 960 |
//
// Distance and Angle describe the move from one copy to the next, so the first move uses i = 0.
// Angle 0 points up, 90 right, 180 down and 270 left, like a compass. Scale is a multiplier, so 1
// keeps the size and 0.9 ^ i shrinks each copy by 10%, around the same pivot the rotation uses. Each new copy sits above the
// previous one in the layer stack, unless Reverse order is on.
//
// ### Works on
//
// Rectangles, ellipses, polygons, stars, lines, vectors, boolean groups, and groups of those.
//
// Text is flattened to vector outlines first. A frame, including an auto layout frame, is taken
// apart. Its own fill and stroke become a rectangle with the same size, corners and effects, and
// its children move out above that rectangle at the same position, then get transformed too.
// Layout and constraints on the frame are lost, and a frame's opacity is multiplied into its
// children. A frame that clips content keeps clipping, and whatever it hides does not count when
// the pivot and the field of view are worked out. When a child spills past the frame, the
// children are wrapped in a Mask group with a rectangle of the frame's outline as the mask, and that
// group stays flat on the front. A Glass effect on the frame is dropped, because it refracts what
// sits behind the layer, which a transformed outline cannot do.
//
// When one selected layer turns into several, such as a frame with text and cards, the results are
// wrapped in a group named after the original. Every frame taken apart comes back as its own group
// with its name, nested the way the frames were, so a list of cards stays a group of card groups.
// An auto layout frame lists its first item at the top of the Layers panel, and the new group keeps
// that reading, so the first item ends up on top. Layers that were inside a group stay in it, so
// masks keep working.
//
// Components, instances, hidden frames, and layers inside an auto layout frame that is not part
// of the selection are skipped. The notification names what was skipped.
//
// ### Rotation
//
// Rotate X and Rotate Y turn the shape toward or away from you. Rotate Z spins it in the canvas
// plane and is applied last, so it rolls the finished 3D result.
//
// The three rotations also accept `n`, the layer number. It counts the selected layers from the
// bottom of the layer stack, so the bottom one is 0, the next is 1, and so on. Inside an auto layout
// frame it counts in layout order, so the first item is 0. A frame and the layers inside it share
// one number. With `20 * n` every selected layer turns 20 degrees further than the one below it,
// and `-20 * n` turns the other way. `n` works without copies, and it combines with `i`, so
// `20 * n + 5 * i` gives each copy a further 5 degrees on top. Set Pivot of to each layer if every
// layer should turn around its own center.
//
// ### Perspective
//
// Field of view sets how far the camera sits from the pivot area. A low value looks almost flat.
// A high value stretches the near edge. At 0 there is no perspective at all. If a rotation swings a
// point behind the camera, the script stops and asks for a lower rotation or field of view.
//
// ### Depth
//
// Depth extrudes each shape backward by that many pixels, so a rectangle turns into a slab. Each
// shape then becomes a group of vector layers named Front face and Side face, plus Back face when
// Back face is on. The faces that point toward the camera sit on top, so the stack flips when you
// turn a shape past edge-on. The Front face keeps its original place, and the Side face and Back
// face follow the same rotation.
//
// The Side face is one seamless shape that copies the solid fill of the shape, 25% darker. It has
// no stroke. When the shape has only an image fill, the Side face stretches that image along the
// extrusion, 30% darker. The Back face copies the fills and strokes of the front. It is off by
// default, so a shape you turn past edge-on shows its front from behind.
//
// Individual decides which shapes get that depth. Off extrudes only the outermost layer of each
// selected item, so a frame becomes one slab and the layers inside it are drawn flat on its front.
// On extrudes every shape. Items that were selected on their own always get depth.
//
// ### Limits
//
// - Image fills follow the shape in true perspective. Figma can only place an image with a flat
//   2D transform, so when perspective bends the image visibly, the script bakes it into a new bitmap
//   and gives the Front face that as its one image fill. The bitmap is made at up to 2x the shape's
//   size, so it is resampled and no longer your original file, and it needs the plugin window open.
//   Without perspective, or when it is slight, one flat placement is exact and the original image
//   is kept. A shape with several image fills, tiled images and rotated image fills stay flat.
// - Gradients are not warped. They keep their flat look inside the new outline.
// - Stroke width stays the same on screen instead of foreshortening.
// - Effects such as blur and shadow stay flat.
//
// ## Configuration options
//
// Controls match the Configuration UI. The code key is shown under each label for Source edits.
//
// | Control | Description |
// | --- | --- |
// | **Rotate X**<br>`rotateX` | Degrees, or a formula in `i` or `n`. Positive tilts the top edge away from you. |
// | **Rotate Y**<br>`rotateY` | Degrees, or a formula in `i` or `n`. Positive turns the right edge away from you. |
// | **Rotate Z**<br>`rotateZ` | Degrees, or a formula in `i` or `n`. Positive spins counterclockwise, like Figma's rotation field. |
// | **Field of view**<br>`fov` | Degrees from 0 to 170. 0 removes perspective. |
// | **Pivot of**<br>`pivotOf` | `selection` rotates all layers around one shared pivot. `each layer` rotates each layer around its own. |
// | **Pivot point**<br>`pivotPoint` | Which point of the selection or layer stays in place while it rotates. |
// | **Depth**<br>`depth` | Pixels to extrude backward. 0 keeps a single layer per shape. |
// | **Individual**<br>`extrudeIndividually` | Off extrudes only the outermost layer of each selected item. On extrudes every shape inside it too. |
// | **Back face**<br>`renderBackFace` | Adds a Back face to each extruded shape. Off by default. |
// | **Copies**<br>`copies` | Extra duplicates of the selection, from 0 to 200. 0 only transforms the selection. |
// | **Distance**<br>`copyDistance` | Pixels from one copy to the next, or a formula in `i`. |
// | **Angle**<br>`copyAngle` | Direction of that move in degrees, or a formula in `i`. |
// | **Scale**<br>`copyScale` | Size multiplier of each copy around the pivot, or a formula in `i`. 1 keeps the size. |
// | **Reverse order**<br>`reverseOrder` | Stacks each copy below the previous one instead of above it. |
// @DOC_END

// @UI_CONFIG_START
var rotateX = "0";
var rotateY = "0";
var rotateZ = "0";
var fov = 35;
var pivotOf = "selection";
var pivotPoint = "center";
var depth = 0;
var copies = 0;
var copyDistance = "0";
var copyAngle = "0";
var copyScale = "1";
var extrudeIndividually = false;
var renderBackFace = false;
var reverseOrder = false;
// @UI_CONFIG_END

// @PANEL_START
var __codefigPanel = {
  blocks: [
    { type: "heading", level: 2, text: "Rotation" },
    { key: "rotateX", type: "string", label: "Rotate X", placeholder: "20 * i", helper: "Degrees. Tilts the top edge away from you, and negative tilts it toward you. Use i for the copy number or n for the layer number, like 20 * n, to turn each one further." },
    { key: "rotateY", type: "string", label: "Rotate Y", placeholder: "20 * i", helper: "Degrees. Turns the right edge away from you, and negative turns it toward you. Use i for the copy number or n for the layer number, like 20 * n, to turn each one further." },
    { key: "rotateZ", type: "string", label: "Rotate Z", placeholder: "20 * i", helper: "Degrees. Spins the shape counterclockwise on the canvas, like Figma's rotation field. Use i for the copy number or n for the layer number, like 20 * n." },
    { type: "heading", level: 2, text: "Camera" },
    { key: "fov", type: "number", label: "Field of view", unit: "°", helper: "Sets how strong the perspective looks. Low values look flat, high values exaggerate the near edge. 0 turns perspective off." },
    { type: "heading", level: 2, text: "Pivot" },
    { key: "pivotOf", type: "radio", label: "Pivot of", options: ["selection", "each layer"], helper: "Selection keeps stacked layers in one shared 3D scene. Each layer rotates every shape on its own." },
    { key: "pivotPoint", type: "select", label: "Pivot point", options: ["center", "top left", "top", "top right", "left", "right", "bottom left", "bottom", "bottom right"], helper: "The point that stays in place while the shape rotates. Defaults to the center." },
    { type: "heading", level: 2, text: "Depth" },
    { key: "depth", type: "number", label: "Depth", unit: "px", helper: "How far to extrude each shape backward. 0 keeps one layer. Above 0, each shape becomes a group with a Front face and a Side face, plus a Back face when that switch is on." },
    { key: "extrudeIndividually", type: "boolean", label: "Individual", helper: "Off extrudes only the outermost layer of each selected item, so a frame becomes one slab and its contents stay flat on the front. On extrudes every shape inside as well." },
    { key: "renderBackFace", type: "boolean", label: "Back face", helper: "Off leaves the back out, so each extruded shape is a Front face and a Side face. On adds a Back face, a copy of the front, for when you turn the shape past edge-on." },
    { type: "heading", level: 2, text: "Copies" },
    { key: "copies", type: "number", label: "Copies", helper: "Extra duplicates of the selection. 0 only transforms what is selected. Each copy also gets its own rotation from the formulas above." },
    { key: "copyDistance", type: "string", label: "Distance", placeholder: "120 * 0.8 ^ i", helper: "Pixels from one copy to the next. Enter 120 for an even gap, or use i for the copy number, like 120 * 0.8 ^ i, to shrink it each time." },
    { key: "copyAngle", type: "string", label: "Angle", placeholder: "5 * i", helper: "Direction of each move in degrees. 0 points up, 90 right, 180 down and 270 left. Use i for the copy number, like 5 * i, to curve the line of copies." },
    { key: "copyScale", type: "string", label: "Scale", placeholder: "0.9 ^ i", helper: "Size of each copy as a multiplier, around the pivot. 1 keeps the size, 0.5 halves it and 2 doubles it. Use i for the copy number, like 0.9 ^ i, to shrink each copy a little more. Depth scales with it." },
    { key: "reverseOrder", type: "boolean", label: "Reverse order", helper: "Stacks each copy below the previous one, so the original ends up on top. Off puts each copy above the previous one." }
  ]
};
// @PANEL_END

var CURVE_PIECES = 16;
var MAX_COPIES = 200;
var SIDE_SHADE = 0.75;
var CLIP_FRACTION = 0.02;
var RASTER_TOLERANCE = 1;
var RASTER_SCALE = 2;
var RASTER_MAX_SIDE = 4096;
var RASTER_TIMEOUT_MS = 60000;
var SHAPE_TYPES = ["RECTANGLE", "ELLIPSE", "POLYGON", "STAR", "VECTOR", "LINE", "BOOLEAN_OPERATION"];
var PIVOT_FRACTIONS = {
  "center": [0.5, 0.5],
  "top left": [0, 0],
  "top": [0.5, 0],
  "top right": [1, 0],
  "left": [0, 0.5],
  "right": [1, 0.5],
  "bottom left": [0, 1],
  "bottom": [0.5, 1],
  "bottom right": [1, 1]
};

function degToRad(d) {
  return (d * Math.PI) / 180;
}

/**
 * Compiles a formula in `i`, the copy number, where the original is 0. Supports + - * / ^,
 * parentheses, unary minus, and implicit multiplication like 20i or 2(i + 1). Empty means 0.
 *
 * With `allowLayer`, the formula may also use `n`, the layer number. The result is called as
 * formula(i, n), and n defaults to 0.
 */
function parseExpression(text, label, allowLayer) {
  var src = String(text === undefined || text === null ? "" : text).trim();
  if (src === "") return function () { return 0; };

  var isVar = allowLayer ? /^[iInN]$/ : /^[iI]$/;
  var isLayer = function (t) { return t === "n" || t === "N"; };
  var example = allowLayer ? '"30 * i", "20 * n" or "120 * 0.8 ^ i"' : '"30 * i" or "120 * 0.8 ^ i"';

  var tokens = [];
  var re = allowLayer ? /\s*(\d*\.?\d+|[iInN]|[-+*\/^()x\u00d7])/y : /\s*(\d*\.?\d+|[iI]|[-+*\/^()x\u00d7])/y;
  var pos = 0;
  var m;
  while (pos < src.length) {
    re.lastIndex = pos;
    m = re.exec(src);
    if (!m) {
      if (/^\s*$/.test(src.slice(pos))) break;
      throw new Error(label + " must be a number or a formula in " + (allowLayer ? "i or n" : "i") + ", like " + example);
    }
    tokens.push(m[1]);
    pos = re.lastIndex;
  }

  var at = 0;
  function fail() {
    throw new Error(label + ' is not a valid formula. Try something like "30 + 10 * i"');
  }
  function peek() { return tokens[at]; }

  function combine(op, l, r) {
    return function (i, n) {
      var a = l(i, n);
      var b = r(i, n);
      if (op === "+") return a + b;
      if (op === "-") return a - b;
      if (op === "/") return a / b;
      return a * b;
    };
  }

  function parseSum() {
    var left = parseProduct();
    while (peek() === "+" || peek() === "-") {
      var op = tokens[at++];
      left = combine(op, left, parseProduct());
    }
    return left;
  }

  function parseProduct() {
    var left = parseUnary();
    for (;;) {
      var t = peek();
      if (t === "*" || t === "x" || t === "X" || t === "\u00d7") {
        at++;
        left = combine("*", left, parseUnary());
      } else if (t === "/") {
        at++;
        left = combine("/", left, parseUnary());
      } else if (t === "(" || (t !== undefined && isVar.test(t))) {
        left = combine("*", left, parseUnary());
      } else {
        return left;
      }
    }
  }

  function parseUnary() {
    if (peek() === "-") {
      at++;
      var inner = parseUnary();
      return function (i, n) { return -inner(i, n); };
    }
    if (peek() === "+") {
      at++;
      return parseUnary();
    }
    return parsePower();
  }

  function parsePower() {
    var base = parseAtom();
    if (peek() === "^") {
      at++;
      var exp = parseUnary();
      return function (i, n) { return Math.pow(base(i, n), exp(i, n)); };
    }
    return base;
  }

  function parseAtom() {
    var t = tokens[at++];
    if (t === undefined) fail();
    if (t === "i" || t === "I") return function (i) { return i; };
    if (isLayer(t) && allowLayer) return function (i, n) { return n; };
    if (t === "(") {
      var inner = parseSum();
      if (tokens[at++] !== ")") fail();
      return inner;
    }
    if (/^\d|^\./.test(t)) {
      var num = parseFloat(t);
      return function () { return num; };
    }
    return fail();
  }

  var fn = parseSum();
  if (at < tokens.length) fail();

  return function (i, n) {
    n = n || 0;
    var v = fn(i, n);
    if (!isFinite(v)) throw new Error(label + " gives an invalid number when i = " + i + (allowLayer ? " and n = " + n : ""));
    return v;
  };
}

/**
 * Canvas offsets of shapes 0..n from the original. Move i leads from shape i to shape i + 1,
 * using the i-th distance and angle. Angle 0 points up and 90 points right, clockwise.
 */
function copyOffsets(n, distanceFormula, angleFormula) {
  var offsets = [{ x: 0, y: 0 }];
  var x = 0;
  var y = 0;
  for (var i = 0; i < n; i++) {
    var dist = distanceFormula(i);
    var ang = degToRad(angleFormula(i));
    x += dist * Math.sin(ang);
    y -= dist * Math.cos(ang);
    offsets.push({ x: x, y: y });
  }
  return offsets;
}

/**
 * Builds a camera from rotation angles in degrees, a pivot in canvas space, and the
 * size the field of view is measured across.
 */
function buildCamera(rx, ry, rz, fovDeg, pivotX, pivotY, refSize) {
  var d = 0;
  if (fovDeg > 0) {
    d = refSize / 2 / Math.tan(degToRad(fovDeg) / 2);
  }
  return {
    px: pivotX,
    py: pivotY,
    d: d,
    cx: Math.cos(degToRad(rx)),
    sx: Math.sin(degToRad(rx)),
    cy: Math.cos(degToRad(ry)),
    sy: Math.sin(degToRad(ry)),
    // Canvas y points down, so a counterclockwise spin negates the angle.
    cz: Math.cos(degToRad(-rz)),
    sz: Math.sin(degToRad(-rz))
  };
}

/** Rotates a vector about X, then Y, then Z. */
function rotateVector(cam, x, y, z) {
  var y1 = y * cam.cx - z * cam.sx;
  var z1 = y * cam.sx + z * cam.cx;
  var x2 = x * cam.cy + z1 * cam.sy;
  var z2 = -x * cam.sy + z1 * cam.cy;
  var x3 = x2 * cam.cz - y1 * cam.sz;
  var y3 = x2 * cam.sz + y1 * cam.cz;
  return [x3, y3, z2];
}

/**
 * Projects a canvas point and carries a direction (dx, dy) through the same map, so
 * curve tangents stay exact instead of being guessed from neighbouring points.
 */
function projectPoint(cam, x, y, dx, dy, z) {
  var v = rotateVector(cam, x - cam.px, y - cam.py, z || 0);
  var w = rotateVector(cam, dx, dy, 0);
  var s = 1;
  var ds = 0;

  if (cam.d > 0) {
    var gap = cam.d - v[2];
    if (gap < cam.d * CLIP_FRACTION) {
      throw new Error("A point swings behind the camera. Lower the rotation or raise the field of view.");
    }
    s = cam.d / gap;
    ds = (cam.d * w[2]) / (gap * gap);
  }

  return {
    x: cam.px + v[0] * s,
    y: cam.py + v[1] * s,
    dx: w[0] * s + v[0] * ds,
    dy: w[1] * s + v[1] * ds
  };
}

function applyMatrix(m, x, y) {
  return { x: m[0][0] * x + m[0][1] * y + m[0][2], y: m[1][0] * x + m[1][1] * y + m[1][2] };
}

function applyLinear(m, x, y) {
  return { x: m[0][0] * x + m[0][1] * y, y: m[1][0] * x + m[1][1] * y };
}

function invertMatrix(m) {
  var det = m[0][0] * m[1][1] - m[0][1] * m[1][0];
  var a = m[1][1] / det;
  var b = -m[0][1] / det;
  var c = -m[1][0] / det;
  var d = m[0][0] / det;
  return [
    [a, b, -(a * m[0][2] + b * m[1][2])],
    [c, d, -(c * m[0][2] + d * m[1][2])]
  ];
}

function multiplyMatrix(p, q) {
  return [
    [
      p[0][0] * q[0][0] + p[0][1] * q[1][0],
      p[0][0] * q[0][1] + p[0][1] * q[1][1],
      p[0][0] * q[0][2] + p[0][1] * q[1][2] + p[0][2]
    ],
    [
      p[1][0] * q[0][0] + p[1][1] * q[1][0],
      p[1][0] * q[0][1] + p[1][1] * q[1][1],
      p[1][0] * q[0][2] + p[1][1] * q[1][2] + p[1][2]
    ]
  ];
}

/** Samples a cubic and its derivative at n + 1 evenly spaced parameters, projected. */
function projectCubicSamples(cam, p0, p1, p2, p3, n, z) {
  var samples = [];
  for (var k = 0; k <= n; k++) {
    var t = k / n;
    var mt = 1 - t;
    var x = mt * mt * mt * p0.x + 3 * mt * mt * t * p1.x + 3 * mt * t * t * p2.x + t * t * t * p3.x;
    var y = mt * mt * mt * p0.y + 3 * mt * mt * t * p1.y + 3 * mt * t * t * p2.y + t * t * t * p3.y;
    var dx = 3 * mt * mt * (p1.x - p0.x) + 6 * mt * t * (p2.x - p1.x) + 3 * t * t * (p3.x - p2.x);
    var dy = 3 * mt * mt * (p1.y - p0.y) + 6 * mt * t * (p2.y - p1.y) + 3 * t * t * (p3.y - p2.y);
    samples.push(projectPoint(cam, x, y, dx, dy, z));
  }
  return samples;
}

/**
 * Expands one loop of original segment indices into the matching sub-segment indices,
 * reversing a segment's pieces wherever the loop walks it end to start.
 */
function remapLoop(loop, segments, segMap) {
  var result = [];
  var cur = null;
  for (var i = 0; i < loop.length; i++) {
    var seg = segments[loop[i]];
    var forward;
    if (i === 0) {
      var nextSeg = segments[loop[(i + 1) % loop.length]];
      forward = loop.length === 1 || seg.end === nextSeg.start || seg.end === nextSeg.end;
    } else {
      forward = seg.start === cur;
    }
    cur = forward ? seg.end : seg.start;
    var map = segMap[loop[i]];
    for (var j = 0; j < map.count; j++) {
      result.push(forward ? map.first + j : map.first + map.count - 1 - j);
    }
  }
  return result;
}

/**
 * Takes a vector network in local space and returns the projected network in canvas
 * space, with each curve split into short pieces so the projection stays accurate.
 */
function transformNetwork(net, matrix, cam, pieces, z) {
  var vertices = [];
  var segments = [];
  var segMap = [];
  var i;

  var abs = net.vertices.map(function (v) {
    return applyMatrix(matrix, v.x, v.y);
  });

  for (i = 0; i < net.vertices.length; i++) {
    var p = projectPoint(cam, abs[i].x, abs[i].y, 0, 0, z);
    var vert = { x: p.x, y: p.y };
    if (net.vertices[i].strokeCap !== undefined) vert.strokeCap = net.vertices[i].strokeCap;
    if (net.vertices[i].strokeJoin !== undefined) vert.strokeJoin = net.vertices[i].strokeJoin;
    vertices.push(vert);
  }

  net.segments.forEach(function (seg, idx) {
    var ts = applyLinear(matrix, seg.tangentStart.x, seg.tangentStart.y);
    var te = applyLinear(matrix, seg.tangentEnd.x, seg.tangentEnd.y);
    var a = abs[seg.start];
    var b = abs[seg.end];
    var straight = ts.x === 0 && ts.y === 0 && te.x === 0 && te.y === 0;

    if (straight) {
      segMap[idx] = { first: segments.length, count: 1 };
      segments.push({ start: seg.start, end: seg.end, tangentStart: { x: 0, y: 0 }, tangentEnd: { x: 0, y: 0 } });
      return;
    }

    var samples = projectCubicSamples(
      cam,
      a,
      { x: a.x + ts.x, y: a.y + ts.y },
      { x: b.x + te.x, y: b.y + te.y },
      b,
      pieces,
      z
    );
    var third = 1 / (3 * pieces);
    var ids = [seg.start];
    for (var k = 1; k < pieces; k++) {
      vertices.push({ x: samples[k].x, y: samples[k].y });
      ids.push(vertices.length - 1);
    }
    ids.push(seg.end);

    segMap[idx] = { first: segments.length, count: pieces };
    for (var j = 0; j < pieces; j++) {
      segments.push({
        start: ids[j],
        end: ids[j + 1],
        tangentStart: { x: samples[j].dx * third, y: samples[j].dy * third },
        tangentEnd: { x: -samples[j + 1].dx * third, y: -samples[j + 1].dy * third }
      });
    }
  });

  var regions = (net.regions || []).map(function (region) {
    var out = {
      windingRule: region.windingRule,
      loops: region.loops.map(function (loop) {
        return remapLoop(loop, net.segments, segMap);
      })
    };
    if (region.fills !== undefined) out.fills = region.fills;
    if (region.fillStyleId !== undefined) out.fillStyleId = region.fillStyleId;
    return out;
  });

  return { vertices: vertices, segments: segments, regions: regions };
}

/** Smallest x and y over every vertex and control point of a network. */
function networkOrigin(net) {
  var minX = Infinity;
  var minY = Infinity;
  net.vertices.forEach(function (v) {
    minX = Math.min(minX, v.x);
    minY = Math.min(minY, v.y);
  });
  net.segments.forEach(function (s) {
    var a = net.vertices[s.start];
    var b = net.vertices[s.end];
    minX = Math.min(minX, a.x + s.tangentStart.x, b.x + s.tangentEnd.x);
    minY = Math.min(minY, a.y + s.tangentStart.y, b.y + s.tangentEnd.y);
  });
  return { x: minX, y: minY };
}

function shiftNetwork(net, dx, dy) {
  net.vertices.forEach(function (v) {
    v.x -= dx;
    v.y -= dy;
  });
}

function parentAbsoluteMatrix(node) {
  var parent = node.parent;
  if (parent && parent.absoluteTransform) return parent.absoluteTransform;
  return [[1, 0, 0], [0, 1, 0]];
}

/** Gives a node the canvas transform `abs`, whatever space its parent measures in. */
function restoreAbsolute(node, abs) {
  var inv = invertMatrix(parentAbsoluteMatrix(node));
  node.relativeTransform = multiplyMatrix(inv, abs);

  // Children of groups can sit in a different coordinate space, so correct what is left.
  var actual = node.absoluteTransform;
  var ex = abs[0][2] - actual[0][2];
  var ey = abs[1][2] - actual[1][2];
  if (Math.abs(ex) > 1e-3 || Math.abs(ey) > 1e-3) {
    var d = applyLinear(inv, ex, ey);
    var rt = node.relativeTransform;
    node.relativeTransform = [
      [rt[0][0], rt[0][1], rt[0][2] + d.x],
      [rt[1][0], rt[1][1], rt[1][2] + d.y]
    ];
  }
}

/** Places a node so its local origin lands at (x, y) on the canvas with no rotation. */
function placeNode(node, x, y) {
  restoreAbsolute(node, [[1, 0, x], [0, 1, y]]);
}

async function writeNetwork(vector, net) {
  if (typeof vector.setVectorNetworkAsync === "function") {
    await vector.setVectorNetworkAsync(net);
  } else {
    vector.vectorNetwork = net;
  }
}

function inAutoLayout(node) {
  var parent = node.parent;
  return !!(parent && parent.layoutMode && parent.layoutMode !== "NONE" && node.layoutPositioning !== "ABSOLUTE");
}

var SETTABLE_PAINTS = ["SOLID", "GRADIENT_LINEAR", "GRADIENT_RADIAL", "GRADIENT_ANGULAR", "GRADIENT_DIAMOND", "IMAGE", "VIDEO"];

/** Paints a shape accepts. Frames can also hold pattern paints, which cannot be set elsewhere. */
function settablePaints(paints) {
  if (!Array.isArray(paints)) return [];
  return paints.filter(function (p) {
    return SETTABLE_PAINTS.indexOf(p.type) !== -1;
  });
}

function hasVisiblePaint(paints) {
  return Array.isArray(paints) && paints.some(function (p) {
    return p.visible !== false;
  });
}

/** Flattens text into a vector, loading its fonts first if Figma asks for them. */
async function textToVector(text) {
  try {
    return flattenNode(text);
  } catch (error) {
    var fonts = text.getRangeAllFontNames(0, text.characters.length);
    for (var i = 0; i < fonts.length; i++) {
      await figma.loadFontAsync(fonts[i]);
    }
    return flattenNode(text);
  }
}

var RADIUS_KEYS = ["topLeftRadius", "topRightRadius", "bottomLeftRadius", "bottomRightRadius", "cornerSmoothing"];
var STROKE_KEYS = ["strokeTopWeight", "strokeRightWeight", "strokeBottomWeight", "strokeLeftWeight", "strokeAlign", "strokeJoin", "strokeMiterLimit", "dashPattern"];

/** A rectangle with the frame's size, corners, fills, strokes and effects, in the frame's place. */
async function frameBackground(frame) {
  var rect = figma.createRectangle();
  try {
    await copyFrameLook(frame, rect);
  } catch (error) {
    rect.remove();
    throw error;
  }
  return rect;
}

async function copyFrameLook(frame, rect) {
  var parent = frame.parent;
  parent.insertChild(parent.children.indexOf(frame), rect);
  rect.name = frame.name;
  rect.resize(frame.width, frame.height);
  rect.relativeTransform = frame.relativeTransform;
  rect.opacity = frame.opacity;
  // Frames default to Pass through, which a rectangle does not accept.
  if (frame.blendMode !== "PASS_THROUGH") rect.blendMode = frame.blendMode;
  RADIUS_KEYS.forEach(function (key) {
    if (typeof frame[key] === "number") rect[key] = frame[key];
  });
  rect.fills = settablePaints(frame.fills);
  rect.strokes = settablePaints(frame.strokes);
  STROKE_KEYS.forEach(function (key) {
    if (frame[key] !== undefined && frame[key] !== figma.mixed) rect[key] = frame[key];
  });

  // Glass refracts what sits behind the layer, which a transformed outline cannot do. Figma also
  // drops every fill to 20% opacity when glass is added, so it is left behind.
  var hasGlass = frame.effects.some(function (e) { return e.type === "GLASS"; });
  rect.effects = frame.effects.filter(function (e) { return e.type !== "GLASS"; });

  // Shared styles are applied last because setting a style id replaces the raw values.
  var styles = [
    ["fillStyleId", "setFillStyleIdAsync"],
    ["strokeStyleId", "setStrokeStyleIdAsync"]
  ];
  if (!hasGlass) styles.push(["effectStyleId", "setEffectStyleIdAsync"]);
  for (var i = 0; i < styles.length; i++) {
    var id = frame[styles[i][0]];
    if (typeof id === "string" && id !== "") {
      try {
        await rect[styles[i][1]](id);
      } catch (error) {
        // The raw values copied above still match the style.
      }
    }
  }
}

/** True when a clipping frame hides part of a child, so the frame's outline has to stay as a mask. */
function childrenSpill(frame, children) {
  var box = frame.absoluteBoundingBox;
  if (!box) return false;
  var radius = typeof frame.cornerRadius === "number" ? frame.cornerRadius : 0;
  if (frame.cornerRadius === figma.mixed) radius = Math.max.apply(null, RADIUS_KEYS.slice(0, 4).map(function (k) { return frame[k] || 0; }));
  var inset = radius * 0.3;
  return children.some(function (child) {
    var b = child.absoluteBoundingBox;
    if (!b) return false;
    return (
      b.x < box.x + inset - 0.5 ||
      b.y < box.y + inset - 0.5 ||
      b.x + b.width > box.x + box.width - inset + 0.5 ||
      b.y + b.height > box.y + box.height - inset + 0.5
    );
  });
}

/** A plain rectangle with the frame's size, corners and place, to mask its children with. */
function frameMask(frame) {
  var mask = figma.createRectangle();
  var parent = frame.parent;
  parent.insertChild(parent.children.indexOf(frame), mask);
  mask.name = "Image mask";
  mask.resize(frame.width, frame.height);
  mask.relativeTransform = frame.relativeTransform;
  RADIUS_KEYS.forEach(function (key) {
    if (typeof frame[key] === "number") mask[key] = frame[key];
  });
  mask.fills = [{ type: "SOLID", color: { r: 0, g: 0, b: 0 } }];
  return mask;
}

/**
 * Replaces a frame by a rectangle for its own fill and stroke, with its children moved out
 * above it at the same canvas position. Returns the rectangle (or null), the children, and a
 * mask rectangle (or null) when the frame clips content that spills past its outline.
 */
async function dissolveFrame(frame) {
  var parent = frame.parent;
  var background = null;
  if (hasVisiblePaint(frame.fills) || hasVisiblePaint(frame.strokes)) {
    background = await frameBackground(frame);
  }
  var children = frame.children.slice();
  var mask = frame.clipsContent && childrenSpill(frame, children) ? frameMask(frame) : null;

  // Read every position first and freeze the layout, because each child that leaves an auto
  // layout frame would otherwise reflow the ones still inside.
  var positions = children.map(function (child) {
    return child.absoluteTransform;
  });
  var autoLayout = !!frame.layoutMode && frame.layoutMode !== "NONE";
  if (autoLayout) frame.layoutMode = "NONE";

  // An auto layout frame lists its first item at the top of the Layers panel, while a plain
  // group lists its last item there. Inserting in reverse keeps the panel reading the same way.
  var order = children.map(function (child, i) { return i; });
  if (autoLayout) order.reverse();
  order.forEach(function (i) {
    var child = children[i];
    child.opacity = child.opacity * frame.opacity;
    parent.insertChild(parent.children.indexOf(frame), child);
    restoreAbsolute(child, positions[i]);
  });
  frame.remove();
  return { background: background, children: children, mask: mask };
}

/**
 * Collects the shapes to transform. Text is flattened to a vector, and frames dissolve into a
 * background rectangle plus their children, so everything ends up as a plain shape.
 *
 * When `flags` is given, it receives one entry per target. An entry is true for a shape that sits
 * inside a frame, which is the shape Depth leaves flat unless Individual is on.
 *
 * When `clips` is given, it receives one entry for each clipping frame whose children spill past
 * it. The entry names the target that is the frame's mask and the range of targets it masks.
 * Inner frames are listed before the frames around them.
 *
 * When `boxes` is given, it receives one entry per target, the area that clipping frames around it
 * leave visible, or null when nothing clips it.
 *
 * When `frames` is given, it receives one entry for each dissolved frame, with its name, the node
 * it sat in, and the range of targets it turned into. Inner frames are listed before outer ones.
 */
async function prepareTargets(nodes, targets, skipped, flags, nested, clips, boxes, clipBox, frames) {
  function add(shape) {
    targets.push(shape);
    if (flags) flags.push(!!nested);
    if (boxes) boxes.push(clipBox || null);
  }

  for (var i = 0; i < nodes.length; i++) {
    var node = nodes[i];
    if (node.locked) {
      skipped.push(node.name + " (locked)");
      continue;
    }
    if (inAutoLayout(node)) {
      skipped.push(node.name + " (auto layout)");
      continue;
    }
    if (node.type === "GROUP") {
      await prepareTargets(node.children.slice(), targets, skipped, flags, nested, clips, boxes, clipBox, frames);
    } else if (node.type === "FRAME") {
      if (node.visible === false) {
        skipped.push(node.name + " (hidden frame)");
        continue;
      }
      // What a clipping frame hides is not part of the scene, so it must not move the pivot.
      var innerBox = node.clipsContent ? intersectBounds(clipBox, node.absoluteBoundingBox) : clipBox;
      var host = node.parent;
      var frameName = node.name;
      var startAt = targets.length;
      var parts = await dissolveFrame(node);
      if (parts.background) add(parts.background);
      var maskAt = -1;
      if (parts.mask) {
        maskAt = targets.length;
        add(parts.mask);
      }
      await prepareTargets(parts.children, targets, skipped, flags, true, clips, boxes, innerBox, frames);
      if (parts.mask && clips) clips.push({ mask: maskAt, from: maskAt + 1, to: targets.length });
      if (frames) frames.push({ name: frameName, parent: host, from: startAt, to: targets.length });
    } else if (node.type === "TEXT") {
      try {
        add(await textToVector(node));
      } catch (error) {
        skipped.push(node.name + " (text)");
      }
    } else if (SHAPE_TYPES.indexOf(node.type) !== -1) {
      add(node);
    } else {
      skipped.push(node.name + " (" + node.type.toLowerCase() + ")");
    }
  }
}

/** The overlap of two bounds, or the other one when either is missing or they do not overlap. */
function intersectBounds(a, b) {
  if (!a || !b) return a || b || null;
  var x0 = Math.max(a.x, b.x);
  var y0 = Math.max(a.y, b.y);
  var x1 = Math.min(a.x + a.width, b.x + b.width);
  var y1 = Math.min(a.y + a.height, b.y + b.height);
  return x1 > x0 && y1 > y0 ? { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } : a;
}

function unionBoundsOf(boundsList) {
  var minX = Infinity;
  var minY = Infinity;
  var maxX = -Infinity;
  var maxY = -Infinity;
  boundsList.forEach(function (b) {
    if (!b) return;
    minX = Math.min(minX, b.x);
    minY = Math.min(minY, b.y);
    maxX = Math.max(maxX, b.x + b.width);
    maxY = Math.max(maxY, b.y + b.height);
  });
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function cameraForBounds(bounds, rot, offset) {
  var frac = PIVOT_FRACTIONS[pivotPoint] || PIVOT_FRACTIONS["center"];
  return buildCamera(
    rot.x,
    rot.y,
    rot.z,
    Number(fov) || 0,
    bounds.x + offset.x + bounds.width * frac[0],
    bounds.y + offset.y + bounds.height * frac[1],
    Math.max(bounds.width, bounds.height, 1)
  );
}

/** Throws if any corner of the bounds, once moved and rotated, lands behind the camera. */
function assertInFront(cam, bounds, offset, depth, scale) {
  var zs = depth > 0 ? [0, -depth] : [0];
  var xs = [bounds.x, bounds.x + bounds.width];
  var ys = [bounds.y, bounds.y + bounds.height];
  xs.forEach(function (x) {
    ys.forEach(function (y) {
      zs.forEach(function (z) {
        var sx = cam.px + scale * (x + offset.x - cam.px);
        var sy = cam.py + scale * (y + offset.y - cam.py);
        projectPoint(cam, sx, sy, 0, 0, z * scale);
      });
    });
  });
}

/** Moves the network to the origin of its own bounds, writes it, and places the node. */
async function placeNetwork(vector, net) {
  var origin = networkOrigin(net);
  shiftNetwork(net, origin.x, origin.y);

  await writeNetwork(vector, net);

  // Figma may re-anchor the network at the new bounds, so measure what it kept.
  var back = vector.vectorNetwork.vertices[0];
  var kept = net.vertices[0];
  placeNode(vector, origin.x + (kept.x - back.x), origin.y + (kept.y - back.y));
}

/** Signed area of the polygon through the given points, positive when it runs clockwise on screen. */
function signedArea(points) {
  var sum = 0;
  for (var i = 0; i < points.length; i++) {
    var a = points[i];
    var b = points[(i + 1) % points.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return sum / 2;
}

/**
 * Joins the front and back outlines into one network for the side. Each segment of the outline
 * becomes a four-sided panel, and every panel is wound the same way and put in a single region,
 * so the fill rule unions them into one seamless shape. Panels wound the other way would cancel
 * the ones they overlap and leave holes.
 */
function buildSideNetwork(front, back) {
  var count = front.vertices.length;
  var total = front.segments.length;
  var vertices = front.vertices.concat(back.vertices).map(function (v) {
    return { x: v.x, y: v.y };
  });
  var zero = { x: 0, y: 0 };
  var segments = front.segments.concat(
    back.segments.map(function (seg) {
      return {
        start: seg.start + count,
        end: seg.end + count,
        tangentStart: seg.tangentStart,
        tangentEnd: seg.tangentEnd
      };
    })
  );
  var links = {};

  function link(v) {
    if (links[v] === undefined) {
      links[v] = segments.length;
      segments.push({ start: v, end: v + count, tangentStart: zero, tangentEnd: zero });
    }
    return links[v];
  }

  var loops = front.segments.map(function (seg, j) {
    var loop = [j, link(seg.end), total + j, link(seg.start)];
    var corners = [vertices[seg.start], vertices[seg.end], vertices[seg.end + count], vertices[seg.start + count]];
    return signedArea(corners) < 0 ? loop.reverse() : loop;
  });

  return { vertices: vertices, segments: segments, regions: [{ windingRule: "NONZERO", loops: loops }] };
}

function darkenPaint(paint) {
  if (paint.type !== "SOLID") return paint;
  return {
    type: "SOLID",
    color: { r: paint.color.r * SIDE_SHADE, g: paint.color.g * SIDE_SHADE, b: paint.color.b * SIDE_SHADE },
    opacity: paint.opacity === undefined ? 1 : paint.opacity,
    visible: paint.visible === undefined ? true : paint.visible
  };
}

function firstVisibleSolid(paints) {
  if (!Array.isArray(paints)) return null;
  for (var i = 0; i < paints.length; i++) {
    if (paints[i].type === "SOLID" && paints[i].visible !== false) return paints[i];
  }
  return null;
}

/** Gives the side the front's solid fill, darkened, and no stroke. Returns false if there was no solid. */
function styleSide(side, front) {
  var source = firstVisibleSolid(front.fills) || firstVisibleSolid(front.strokes);
  side.strokes = [];
  if (!source) return false;
  side.fills = [darkenPaint(source)];
  return true;
}

/**
 * Unions the side's panels into one clean outline and flattens it, like Union then Flatten in
 * Figma. If Figma refuses, the side keeps its panels, which still render as one shape.
 */
function mergeSide(side) {
  var parent = side.parent;
  var at = parent.children.indexOf(side);
  var fills = side.fills;
  var strokes = side.strokes;
  try {
    var union = figma.union([side], parent, at);
    var merged = figma.flatten([union], parent, at);
    merged.fills = fills;
    merged.strokes = strokes;
    return merged;
  } catch (error) {
    console.log("[3D transform] Side face not merged: " + error.message);
    return side;
  }
}

/** Determinant of a 3x3 matrix. */
function det3(m) {
  return (
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0])
  );
}

/** Solves a 3x3 linear system with Cramer's rule. Returns null when it is singular. */
function solve3(m, b) {
  var det = det3(m);
  if (Math.abs(det) < 1e-12) return null;
  return [0, 1, 2].map(function (c) {
    return det3(m.map(function (row, i) {
      var copy = row.slice();
      copy[c] = b[i];
      return copy;
    })) / det;
  });
}

/** Least-squares 2x3 affine map from (u, v) to (x, y) through the sample pairs. */
function fitAffine(pairs) {
  var m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  var bx = [0, 0, 0];
  var by = [0, 0, 0];
  pairs.forEach(function (p) {
    var row = [p.u, p.v, 1];
    for (var i = 0; i < 3; i++) {
      for (var j = 0; j < 3; j++) m[i][j] += row[i] * row[j];
      bx[i] += row[i] * p.x;
      by[i] += row[i] * p.y;
    }
  });
  var a = solve3(m, bx);
  var b = solve3(m, by);
  return a && b ? [a, b] : null;
}

/**
 * Maps canvas points back to the unit square of the original shape, using the flat map that
 * best matches the projected shape at depth z. Returns null when the shape is edge-on.
 */
function canvasToUnit(cam, matrix, w, h, z) {
  var pairs = [];
  for (var i = 0; i <= 4; i++) {
    for (var j = 0; j <= 4; j++) {
      var abs = applyMatrix(matrix, (i / 4) * w, (j / 4) * h);
      var p = projectPoint(cam, abs.x, abs.y, 0, 0, z);
      pairs.push({ u: i / 4, v: j / 4, x: p.x, y: p.y });
    }
  }
  var fit = fitAffine(pairs);
  if (!fit) return null;
  var det = fit[0][0] * fit[1][1] - fit[0][1] * fit[1][0];
  if (!(Math.abs(det) > 1e-6 * w * h)) return null;
  return invertMatrix(fit);
}

/**
 * Where an image paint sits on a node of size w by h, as the matrix Figma stores for a crop. It
 * takes a point of the node, scaled to 0..1, to a point of the image, scaled to 0..1. Returns null
 * for paints that cannot be expressed that way.
 */
async function imagePlacement(paint, w, h) {
  if (paint.type !== "IMAGE" || paint.visible === false || !paint.imageHash) return null;
  if (paint.scaleMode === "CROP") return paint.imageTransform || null;
  if ((paint.scaleMode !== "FILL" && paint.scaleMode !== "FIT") || paint.rotation) return null;

  var size = null;
  try {
    var image = figma.getImageByHash(paint.imageHash);
    size = image ? await image.getSizeAsync() : null;
  } catch (error) {
    size = null;
  }
  if (!size || !size.width || !size.height) return null;

  var pick = paint.scaleMode === "FILL" ? Math.max : Math.min;
  var s = pick(w / size.width, h / size.height);
  var ax = w / (size.width * s);
  var ay = h / (size.height * s);
  return [[ax, 0, 0.5 - ax / 2], [0, ay, 0.5 - ay / 2]];
}

/** One placement per paint, or null where the paint is not an image Figma can move. */
async function imagePlacements(paints, w, h) {
  var out = [];
  if (!Array.isArray(paints) || !(w > 0) || !(h > 0)) return out;
  for (var i = 0; i < paints.length; i++) {
    out.push(await imagePlacement(paints[i], w, h));
  }
  return out;
}

/**
 * Re-places the image fills of a node so they follow the transformed outline. `toUnit` takes
 * canvas points to the unit square of the original shape. The node must already hold its new
 * outline, with no rotation. A darkened copy uses the exposure filter.
 */
function warpImagePaints(node, placements, toUnit, darken) {
  var paints = node.fills;
  if (!toUnit || !Array.isArray(paints) || !(node.width > 0) || !(node.height > 0)) return;

  var t = node.absoluteTransform;
  var toCanvas = [[node.width, 0, t[0][2]], [0, node.height, t[1][2]]];
  var toImage = multiplyMatrix(toUnit, toCanvas);
  var moved = false;

  var next = paints.map(function (paint, i) {
    if (!placements[i]) return paint;
    moved = true;
    var copy = Object.assign({}, paint, {
      scaleMode: "CROP",
      imageTransform: multiplyMatrix(placements[i], toImage)
    });
    if (darken) copy.filters = Object.assign({}, paint.filters, { exposure: -0.3 });
    return copy;
  });
  if (moved) node.fills = next;
}

/** Worst distance, in pixels, between the projected shape and the best flat fit of it. */
function affineFitError(cam, matrix, w, h, z) {
  var pairs = [];
  for (var i = 0; i <= 8; i++) {
    for (var j = 0; j <= 8; j++) {
      var abs = applyMatrix(matrix, (i / 8) * w, (j / 8) * h);
      var p = projectPoint(cam, abs.x, abs.y, 0, 0, z);
      pairs.push({ u: i / 8, v: j / 8, x: p.x, y: p.y });
    }
  }
  var fit = fitAffine(pairs);
  if (!fit) return 0;
  var worst = 0;
  pairs.forEach(function (p) {
    var q = applyMatrix(fit, p.u, p.v);
    worst = Math.max(worst, Math.hypot(q.x - p.x, q.y - p.y));
  });
  return worst;
}

/** Solves A x = b for a square system by Gaussian elimination. Returns null when it is singular. */
function solveLinear(a, b) {
  var n = b.length;
  var m = a.map(function (row, i) { return row.concat([b[i]]); });
  for (var c = 0; c < n; c++) {
    var pivot = c;
    for (var r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[pivot][c])) pivot = r;
    if (Math.abs(m[pivot][c]) < 1e-12) return null;
    var swap = m[c];
    m[c] = m[pivot];
    m[pivot] = swap;
    for (var r2 = 0; r2 < n; r2++) {
      if (r2 === c) continue;
      var f = m[r2][c] / m[c][c];
      for (var k = c; k <= n; k++) m[r2][k] -= f * m[c][k];
    }
  }
  return m.map(function (row, i) { return row[n] / row[i]; });
}

/** The 3x3 projective map, row-major, that takes the unit square's corners to the four given points. */
function homographyFromUnitSquare(points) {
  var unit = [[0, 0], [1, 0], [1, 1], [0, 1]];
  var rows = [];
  var rhs = [];
  unit.forEach(function (c, i) {
    var u = c[0];
    var v = c[1];
    var x = points[i].x;
    var y = points[i].y;
    rows.push([u, v, 1, 0, 0, 0, -u * x, -v * x]);
    rhs.push(x);
    rows.push([0, 0, 0, u, v, 1, -u * y, -v * y]);
    rhs.push(y);
  });
  var h = solveLinear(rows, rhs);
  return h ? [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1] : null;
}

function multiply3(p, q) {
  var out = [];
  for (var i = 0; i < 3; i++) {
    for (var j = 0; j < 3; j++) {
      out.push(p[i * 3] * q[j] + p[i * 3 + 1] * q[3 + j] + p[i * 3 + 2] * q[6 + j]);
    }
  }
  return out;
}

function invert3(m) {
  var det =
    m[0] * (m[4] * m[8] - m[5] * m[7]) -
    m[1] * (m[3] * m[8] - m[5] * m[6]) +
    m[2] * (m[3] * m[7] - m[4] * m[6]);
  if (Math.abs(det) < 1e-18) return null;
  return [
    (m[4] * m[8] - m[5] * m[7]) / det,
    (m[2] * m[7] - m[1] * m[8]) / det,
    (m[1] * m[5] - m[2] * m[4]) / det,
    (m[5] * m[6] - m[3] * m[8]) / det,
    (m[0] * m[8] - m[2] * m[6]) / det,
    (m[2] * m[3] - m[0] * m[5]) / det,
    (m[3] * m[7] - m[4] * m[6]) / det,
    (m[1] * m[6] - m[0] * m[7]) / det,
    (m[0] * m[4] - m[1] * m[3]) / det
  ];
}

var warpRequests = 0;

/**
 * Asks the plugin UI, which has a canvas, to resample an image. Resolves with PNG bytes, or null
 * when there is no UI, it fails, or it takes longer than the timeout.
 */
function requestImageWarp(payload, timeoutMs) {
  return new Promise(function (resolve) {
    if (typeof figma === "undefined" || !figma.ui || typeof figma.ui.on !== "function") {
      resolve(null);
      return;
    }
    var id = "image-warp-" + Date.now() + "-" + ++warpRequests;
    var timer = null;
    var settled = false;

    function done(bytes, reason) {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      figma.ui.off("message", onMessage);
      if (!bytes && reason) console.log("[3D transform] Image warp: " + reason);
      resolve(bytes);
    }
    function onMessage(msg) {
      if (!msg || msg.type !== "CODEFIG_IMAGE_WARP_RESULT" || msg.id !== id) return;
      done(msg.error ? null : msg.bytes, msg.error);
    }

    figma.ui.on("message", onMessage);
    timer = setTimeout(function () { done(null, "the UI did not answer"); }, timeoutMs);
    figma.ui.postMessage(Object.assign({ type: "CODEFIG_IMAGE_WARP", id: id }, payload));
  });
}

/**
 * Bakes an image fill into a new bitmap that already has the perspective in it, so the shape ends
 * up with one ordinary image fill. The bitmap covers the placed front face. Returns the new paint,
 * or null when it cannot be made, in which case the caller falls back to a flat placement.
 */
async function rasterImagePaint(front, cam, matrix, w, h, paint, placement) {
  try {
    var corners = [[0, 0], [w, 0], [w, h], [0, h]].map(function (c) {
      var abs = applyMatrix(matrix, c[0], c[1]);
      return projectPoint(cam, abs.x, abs.y, 0, 0, 0);
    });
    var forward = homographyFromUnitSquare(corners);
    var back = forward && invert3(forward);
    var image = figma.getImageByHash(paint.imageHash);
    if (!back || !image || !(front.width > 0) || !(front.height > 0)) return null;

    var scale = Math.min(RASTER_SCALE, RASTER_MAX_SIDE / Math.max(front.width, front.height));
    var ow = Math.max(1, Math.round(front.width * scale));
    var oh = Math.max(1, Math.round(front.height * scale));
    var t = front.absoluteTransform;
    var outToCanvas = [front.width / ow, 0, t[0][2], 0, front.height / oh, t[1][2], 0, 0, 1];
    var toImage = [placement[0][0], placement[0][1], placement[0][2], placement[1][0], placement[1][1], placement[1][2], 0, 0, 1];
    var m = multiply3(toImage, multiply3(back, outToCanvas));

    var bytes = await requestImageWarp(
      { bytes: await image.getBytesAsync(), width: ow, height: oh, matrix: m },
      RASTER_TIMEOUT_MS
    );
    if (!bytes) return null;
    return Object.assign({}, paint, {
      imageHash: figma.createImage(bytes).hash,
      scaleMode: "CROP",
      imageTransform: [[1, 0, 0], [0, 1, 0]]
    });
  } catch (error) {
    console.log("[3D transform] Image warp: " + error.message);
    return null;
  }
}

/** True when the front of the shape points toward the camera. */
function frontFacesCamera(cam, cx, cy) {
  var v = rotateVector(cam, cx - cam.px, cy - cam.py, 0);
  var n = rotateVector(cam, 0, 0, 1);
  if (cam.d <= 0) return n[2] > 0;
  return -v[0] * n[0] - v[1] * n[1] + (cam.d - v[2]) * n[2] > 0;
}

/** Flattens one node. Figma refuses hidden layers, so they are shown for the flatten and hidden again. */
function flattenNode(node) {
  var hidden = node.visible === false;
  if (hidden) node.visible = true;
  var vector;
  try {
    vector = figma.flatten([node]);
  } catch (error) {
    if (hidden) node.visible = false;
    throw error;
  }
  if (hidden) vector.visible = false;
  return vector;
}

async function transformShape(node, cam, offset, depthValue, scale) {
  var name = node.name;
  var bounds = node.absoluteBoundingBox;
  var vector = node.type === "VECTOR" ? node : flattenNode(node);
  var t = vector.absoluteTransform;
  var matrix = [
    [t[0][0] * scale, t[0][1] * scale, cam.px + scale * (t[0][2] + offset.x - cam.px)],
    [t[1][0] * scale, t[1][1] * scale, cam.py + scale * (t[1][2] + offset.y - cam.py)]
  ];
  depthValue = depthValue * scale;
  var source = vector.vectorNetwork;
  var frontNet = transformNetwork(source, matrix, cam, CURVE_PIECES, 0);

  // Read before anything moves, because the outline change resizes the node the images sit in.
  var w = vector.width;
  var h = vector.height;
  var placements = await imagePlacements(vector.fills, w, h);
  var frontUnit = placements.some(Boolean) ? canvasToUnit(cam, matrix, w, h, 0) : null;

  // One image under visible perspective is baked into a new bitmap, since no flat placement can bend.
  var imageAt = placements.reduce(function (acc, p, i) { return p ? acc.concat([i]) : acc; }, []);
  var bake = frontUnit && imageAt.length === 1 && affineFitError(cam, matrix, w, h, 0) > RASTER_TOLERANCE;

  async function finishFront() {
    if (bake) {
      var baked = await rasterImagePaint(vector, cam, matrix, w, h, vector.fills[imageAt[0]], placements[imageAt[0]]);
      if (baked) {
        var next = vector.fills.slice();
        next[imageAt[0]] = baked;
        vector.fills = next;
        return;
      }
    }
    warpImagePaints(vector, placements, frontUnit, false);
  }

  if (!(depthValue > 0)) {
    await placeNetwork(vector, frontNet);
    await finishFront();
    return vector;
  }

  var withBack = renderBackFace === true || renderBackFace === "true";
  var backNet = transformNetwork(source, matrix, cam, CURVE_PIECES, -depthValue);
  var sideNet = buildSideNetwork(frontNet, backNet);
  var side = vector.clone();
  var back = withBack ? vector.clone() : null;

  if (back) await placeNetwork(back, backNet);
  await placeNetwork(side, sideNet);
  await placeNetwork(vector, frontNet);
  var sideIsSolid = styleSide(side, vector);
  side = mergeSide(side);

  await finishFront();
  if (back) warpImagePaints(back, placements, frontUnit ? canvasToUnit(cam, matrix, w, h, -depthValue) : null, false);
  if (!sideIsSolid) warpImagePaints(side, placements, frontUnit, true);

  vector.name = "Front face";
  side.name = "Side face";
  if (back) back.name = "Back face";

  var parent = vector.parent;
  var members = back ? [back, side, vector] : [side, vector];
  var group = figma.group(members, parent, parent.children.indexOf(vector));
  group.name = name;

  var cx = bounds.x + bounds.width / 2 + offset.x;
  var cy = bounds.y + bounds.height / 2 + offset.y;
  var stack = members.slice();
  if (!frontFacesCamera(cam, cx, cy)) stack.reverse();
  stack.forEach(function (layer) {
    group.appendChild(layer);
  });
  return group;
}

/** The ancestor of `node` that sits directly in `root`, or null if it is not inside it. */
function topLevelItem(node, root) {
  var n = node;
  while (n && n.parent !== root) n = n.parent;
  return n || null;
}

/**
 * Puts the results of each dissolved frame back into a group named after it, inner frames first,
 * so the frame's structure survives as nested groups.
 */
function regroupFrames(made, frames) {
  frames.forEach(function (frame) {
    var parent = frame.parent;
    var items = [];
    for (var j = frame.from; j < frame.to; j++) {
      if (!made[j]) continue;
      var item = topLevelItem(made[j], parent);
      if (item && items.indexOf(item) === -1) items.push(item);
    }
    if (items.length < 2) return;
    items.sort(function (a, b) { return parent.children.indexOf(a) - parent.children.indexOf(b); });
    try {
      var group = figma.group(items, parent, parent.children.indexOf(items[0]));
      group.name = frame.name;
    } catch (error) {
      console.log("[3D transform] could not regroup " + frame.name + ": " + error.message);
    }
  });
}

/**
 * Wraps the results a mask covers in a group with the mask at the bottom, so the frame's outline
 * keeps clipping them. Entries are applied inner first and replace their members in `made`.
 */
function applyClips(made, clips) {
  clips.forEach(function (clip) {
    var mask = made[clip.mask];
    if (!mask) return;
    var parent = mask.parent;
    var items = [];
    for (var j = clip.from; j < clip.to; j++) {
      if (!made[j]) continue;
      var item = topLevelItem(made[j], parent);
      if (item && item !== mask && items.indexOf(item) === -1) items.push(item);
    }
    if (!items.length) return;
    try {
      var at = Math.min.apply(null, items.concat([mask]).map(function (n) { return parent.children.indexOf(n); }));
      var group = figma.group(items.concat([mask]), parent, at);
      group.name = "Mask group";
      group.insertChild(0, mask);
      mask.isMask = true;
      for (var k = clip.from; k < clip.to; k++) made[k] = null;
      made[clip.mask] = group;
    } catch (error) {
      console.log("[3D transform] Mask not applied: " + error.message);
    }
  });
}

/**
 * Wraps each copy's results in one group when they came out as several layers. Layers that
 * sit inside an original group move with that whole group, so masks keep working. If the
 * results cannot be grouped cleanly, they are left where they are.
 */
function groupResultSets(resultSets, root, baseName) {
  var flat = [].concat.apply([], resultSets);
  if (!root) return flat;

  var seen = [];
  var itemSets = [];
  for (var k = 0; k < resultSets.length; k++) {
    var items = [];
    for (var i = 0; i < resultSets[k].length; i++) {
      var item = topLevelItem(resultSets[k][i], root);
      if (!item) return flat;
      if (items.indexOf(item) === -1) items.push(item);
    }
    for (var j = 0; j < items.length; j++) {
      if (seen.indexOf(items[j]) !== -1) return flat;
      seen.push(items[j]);
    }
    itemSets.push(items);
  }

  return itemSets.map(function (items, idx) {
    if (items.length < 2) return items[0];
    var at = Math.min.apply(null, items.map(function (n) { return root.children.indexOf(n); }));
    var group = figma.group(items, root, at);
    group.name = idx === 0 ? baseName : baseName + " copy " + idx;
    return group;
  });
}

/** Clones every target once, stacking each clone directly above (or below) the previous shape. */
function cloneTargets(targets, previous, below) {
  return targets.map(function (node, i) {
    var clone = node.clone();
    var parent = node.parent;
    parent.insertChild(parent.children.indexOf(previous[i]) + (below ? 0 : 1), clone);
    return clone;
  });
}

(async function () {
  try {
    var fovValue = Number(fov) || 0;
    if (fovValue < 0 || fovValue > 170) {
      throw new Error("Field of view must be between 0 and 170");
    }
    var count = Math.floor(Number(copies) || 0);
    if (count < 0 || count > MAX_COPIES) {
      throw new Error("Copies must be between 0 and " + MAX_COPIES);
    }

    var depthValue = Number(depth) || 0;
    if (depthValue < 0) {
      throw new Error("Depth cannot be negative");
    }

    var rotFormulas = {
      x: parseExpression(rotateX, "Rotate X", true),
      y: parseExpression(rotateY, "Rotate Y", true),
      z: parseExpression(rotateZ, "Rotate Z", true)
    };
    var offsets = copyOffsets(count, parseExpression(copyDistance, "Distance"), parseExpression(copyAngle, "Angle"));

    var scaleFormula = parseExpression(String(copyScale).trim() === "" ? "1" : copyScale, "Scale");
    for (var q = 0; q <= count; q++) {
      if (!(scaleFormula(q) > 0)) {
        throw new Error("Scale must stay above 0 (copy " + q + " gives " + scaleFormula(q) + ")");
      }
    }

    // One camera per shape and copy. Shared mode builds them all from the combined bounds.
    function makePlan(boundsList, layers) {
      var shared = unionBoundsOf(boundsList);
      return offsets.map(function (offset, k) {
        var cams = boundsList.map(function (own, j) {
          var layer = layers ? layers[j] : j;
          var rot = {
            x: rotFormulas.x(k, layer),
            y: rotFormulas.y(k, layer),
            z: rotFormulas.z(k, layer)
          };
          var bounds = pivotOf === "each layer" ? own : shared;
          var cam = cameraForBounds(bounds, rot, offset);
          assertInFront(cam, bounds, offset, depthValue, scaleFormula(k));
          return cam;
        });
        return { offset: offset, cams: cams, scale: scaleFormula(k) };
      });
    }

    var selection = figma.currentPage.selection.slice();
    if (!selection.length) {
      throw new Error("Select at least one shape");
    }

    // Check the camera on the selection first, so an unusable setting changes nothing.
    makePlan(selection.map(function (n) { return n.absoluteBoundingBox; }).filter(Boolean));

    var root = selection.every(function (n) { return n.parent === selection[0].parent; }) ? selection[0].parent : null;
    var baseName = selection.length === 1 ? selection[0].name : "3D transform";

    var targets = [];
    var skipped = [];
    var inside = [];
    var clips = [];
    var boxes = [];
    var frames = [];
    await prepareTargets(selection, targets, skipped, inside, false, clips, boxes, null, frames);
    if (!targets.length) {
      throw new Error("No supported shapes in the selection");
    }

    // Layer number n. A frame's parts and the layers inside it share the frame's number.
    var masksAt = clips.map(function (clip) { return clip.mask; });
    var layerOf = [];
    var layerCount = -1;
    targets.forEach(function (target, t) {
      if (layerCount < 0 || !(inside[t] || masksAt.indexOf(t) !== -1)) layerCount++;
      layerOf.push(layerCount);
    });

    var plan = makePlan(targets.map(function (n, i) { return intersectBounds(n.absoluteBoundingBox, boxes[i]); }), layerOf);

    // Clones come from the untouched originals, so make them all before transforming any.
    var sets = [targets];
    for (var k = 1; k <= count; k++) {
      sets.push(cloneTargets(targets, sets[k - 1], reverseOrder === true || reverseOrder === "true"));
    }

    var individual = extrudeIndividually === true || extrudeIndividually === "true";

    var masks = clips.map(function (clip) { return clip.mask; });

    var resultSets = [];
    var done = 0;
    for (var s = 0; s < sets.length; s++) {
      var made = [];
      for (var i = 0; i < sets[s].length; i++) {
        var cam = plan[s].cams[i];
        var isMask = masks.indexOf(i) !== -1;
        try {
          made[i] = await transformShape(sets[s][i], cam, plan[s].offset, isMask || (!individual && inside[i]) ? 0 : depthValue, plan[s].scale);
          if (s === 0 && !isMask) done++;
        } catch (error) {
          console.log("[3D transform] " + sets[s][i].name + ": " + error.message);
          skipped.push(sets[s][i].name + " (" + error.message + ")");
        }
      }
      applyClips(made, clips);
      regroupFrames(made, frames);
      resultSets.push(made.filter(Boolean));
    }

    figma.currentPage.selection = groupResultSets(resultSets, root, baseName);

    var message = "Transformed " + done + (done === 1 ? " shape" : " shapes") + " in 3D";
    if (count > 0) {
      message += " with " + count + (count === 1 ? " copy" : " copies");
    }
    if (skipped.length) {
      message += ". Skipped " + skipped.length + ": " + skipped.slice(0, 3).join(", ") + (skipped.length > 3 ? "…" : "");
    }
    figma.notify(message);
  } catch (error) {
    console.log("[3D transform] " + (error && error.message) + "\n" + (error && error.stack ? error.stack : ""));
    figma.notify("Error: " + error.message);
  }
  if (typeof window !== "undefined" && typeof window.codefigRunComplete === "function") {
    window.codefigRunComplete();
  }
})();
