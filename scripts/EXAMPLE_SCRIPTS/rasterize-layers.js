// Rasterize layers
// @DOC_START
// # Replaces heavy layers with high-resolution images and keeps the originals next to them
//
// ## Overview
//
// Each selected layer is rendered to a PNG, including shaders and effects, then grouped with that
// image. The original is hidden by default, so Figma stops rendering it.
//
// To edit again, show the original and hide the image in the Layers panel. Run the script
// afterwards to refresh the image.
//
// ### What changes in the file
//
// - A top-level frame that is grouped is no longer a top-level frame. Prototype flows that start
//   on it need checking.
// - Inside auto layout the pair goes into a transparent frame instead of a group, so the layout
//   keeps its size.
// - Background blur and glass effects render without the layers behind them.
// - Layers inside a component instance or directly in a component set are skipped.
//
// Figma images stop at 4096 px a side. A larger render is made at 4096 px and stretched to the
// layer's size.
//
// Shaders measure in image pixels, so a larger render would shrink their pattern. Layers with a
// shader effect, and shader fills, are rendered at 1x to match the canvas. The rest of the artboard
// uses the chosen resolution.
//
// ## Configuration options
//
// | Control | Description |
// | --- | --- |
// | **Resolution**<br>`resolution` | Image pixels per layer pixel. Shaders always use 1x. |
// | **Hide originals**<br>`hideOriginals` | On hides the source layer behind its image. |
// @DOC_END

@import { showProgress, yieldToUI, codefigRunOpBegin, finishCodefigRunProgress } from "@Core Library"

// @UI_CONFIG_START
var resolution = "2x";
var hideOriginals = true;
// @UI_CONFIG_END

// @PANEL_START
var __codefigPanel = {
  blocks: [
    { key: "resolution", type: "radio", label: "Resolution", options: ["1x", "2x", "3x", "4x"] },
    { key: "hideOriginals", type: "boolean", label: "Hide originals" }
  ]
};
// @PANEL_END

// --- Stamps

function readRole(node) {
  return node.getSharedPluginData('codefig', 'rasterize');
}

function writeRole(node, role) {
  node.setSharedPluginData('codefig', 'rasterize', role);
}

function childWithRole(node, role) {
  if (!node || !('children' in node)) return null;
  for (var i = 0; i < node.children.length; i++) {
    if (readRole(node.children[i]) === role) return node.children[i];
  }
  return null;
}

function isRenderPair(node) {
  return !!node && readRole(node) === 'pair' && !!childWithRole(node, 'original');
}

// --- Targets

/** The render pair a node belongs to, or the node itself. */
function toTarget(node) {
  var n = node;
  while (n && n.type !== 'PAGE') {
    if (isRenderPair(n)) return n;
    n = n.parent;
  }
  return node;
}

function collectTargets(nodes) {
  var out = [];
  var seen = {};
  function add(node) {
    var target = toTarget(node);
    if (seen[target.id]) return;
    seen[target.id] = true;
    if (target.type === 'SECTION') target.children.forEach(add);
    else out.push(target);
  }
  nodes.forEach(add);
  return out;
}

function skipReason(node) {
  var p = node.parent;
  while (p && p.type !== 'PAGE') {
    if (p.type === 'INSTANCE') return 'Inside a component instance';
    p = p.parent;
  }
  if (node.parent.type === 'COMPONENT_SET') return 'Variant inside a component set';
  if (node.parent.type === 'BOOLEAN_OPERATION') return 'Part of a boolean operation';
  if (node.isMask) return 'Used as a mask';
  return null;
}

// --- Geometry

/** Places a node at an absolute position. Groups have no coordinate space of their own. */
function placeAt(node, x, y) {
  var space = node.parent;
  while (space.type === 'GROUP' || space.type === 'BOOLEAN_OPERATION') space = space.parent;
  if (space.type === 'PAGE') {
    node.x = x;
    node.y = y;
    return;
  }
  var t = space.absoluteTransform;
  var a = t[0][0], c = t[0][1], e = t[0][2];
  var b = t[1][0], d = t[1][1], f = t[1][2];
  var det = a * d - b * c;
  node.relativeTransform = [
    [d / det, -c / det, (d * (x - e) - c * (y - f)) / det],
    [-b / det, a / det, (-b * (x - e) + a * (y - f)) / det]
  ];
}

// --- Rendering

/**
 * Exports a node to PNG at the requested scale, or the largest one figma.createImage accepts
 * (4096 px a side). A node between pixels exports a pixel or two larger than its bounds, so the
 * size is read from the PNG itself.
 */
async function exportPng(node, requested) {
  var bounds = node.absoluteRenderBounds || node;
  var scale = Math.min(requested, 4096 / Math.max(bounds.width, bounds.height));
  for (;;) {
    var bytes = await node.exportAsync({ format: 'PNG', constraint: { type: 'SCALE', value: scale } });
    var side = Math.max(readUint32(bytes, 16), readUint32(bytes, 20));
    if (side <= 4096) return { bytes: bytes, scale: scale };
    scale *= 4094 / side;
  }
}

/** A PNG stores its width at byte 16 and its height at byte 20. */
function readUint32(bytes, at) {
  return ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0;
}

function imageFill(bytes) {
  return { type: 'IMAGE', scaleMode: 'FILL', imageHash: figma.createImage(bytes).hash };
}

async function renderImage(node, requested) {
  var bounds = node.absoluteRenderBounds;
  if (!bounds) return null;
  var out = null;
  if (requested > 1 && containsShader(node)) {
    if (hasShader(node, 'effects') || hasShader(node, 'strokes')) {
      requested = 1;
    } else {
      try {
        out = await exportWithBakedShaders(node, requested);
      } catch (e) {
        console.warn(node.name + ': rendered at 1x to keep its shaders. ' + ((e && e.message) || e));
        requested = 1;
      }
    }
  }
  if (!out) out = await exportPng(node, requested);
  return {
    fill: imageFill(out.bytes), scale: out.scale,
    x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height
  };
}

// --- Shaders

function hasShader(node, key) {
  if (!(key in node) || !Array.isArray(node[key])) return false;
  return node[key].some(function (item) { return item.type === 'SHADER' && item.visible !== false; });
}

function containsShader(node) {
  if (!node.visible) return false;
  if (hasShader(node, 'effects') || hasShader(node, 'strokes') || hasShader(node, 'fills')) return true;
  return 'children' in node && node.children.some(containsShader);
}

/**
 * Exports a temporary copy whose shaders are replaced by their 1x renders. The copy sits in a
 * frame the size of the node's visible area, because the artboard may clip the node.
 */
async function exportWithBakedShaders(node, scale) {
  var bounds = node.absoluteRenderBounds;
  var holder = figma.createFrame();
  try {
    holder.name = '__codefig-rasterize';
    holder.fills = [];
    holder.clipsContent = false;

    var crop = figma.createFrame();
    holder.appendChild(crop);
    crop.fills = [];
    crop.clipsContent = true;
    crop.resizeWithoutConstraints(Math.max(0.01, bounds.width), Math.max(0.01, bounds.height));

    var copy = node.clone();
    crop.appendChild(copy);
    placeLike(copy, node.absoluteTransform, bounds);
    await loadFonts(copy);
    await matchVariableModes(copy, node.resolvedVariableModes);
    await bakeShaders(copy, holder);
    return await exportPng(crop, scale);
  } finally {
    holder.remove();
  }
}

/** Gives a node the absolute transform `t`, measured from `origin`. */
function placeLike(node, t, origin) {
  var own = node.relativeTransform;
  var turned = [0, 1].some(function (row) {
    return Math.abs(own[row][0] - t[row][0]) > 1e-6 || Math.abs(own[row][1] - t[row][1]) > 1e-6;
  });
  if (turned) {
    node.relativeTransform = [
      [t[0][0], t[0][1], t[0][2] - origin.x],
      [t[1][0], t[1][1], t[1][2] - origin.y]
    ];
    return;
  }
  node.x = t[0][2] - origin.x;
  node.y = t[1][2] - origin.y;
}

async function bakeShaders(node, holder) {
  if (!containsShader(node)) return;
  if (hasShader(node, 'effects') || hasShader(node, 'strokes')) {
    await bakeLayer(node, holder);
    return;
  }
  if (hasShader(node, 'fills')) await bakeFills(node, holder);
  if (!('children' in node) || !node.children.some(containsShader)) return;

  var parent = node.type === 'INSTANCE' ? node.detachInstance() : node;
  freezeLayout(parent);
  var children = parent.children.slice();
  for (var i = 0; i < children.length; i++) await bakeShaders(children[i], holder);
}

/** Turns auto layout off without moving anything, so a layer can be swapped for its image. */
function freezeLayout(node) {
  if (!('layoutMode' in node) || node.layoutMode === 'NONE') return;
  var width = node.width;
  var height = node.height;
  var spots = node.children.map(function (child) { return { node: child, x: child.x, y: child.y }; });
  node.layoutMode = 'NONE';
  node.resizeWithoutConstraints(width, height);
  spots.forEach(function (spot) {
    spot.node.x = spot.x;
    spot.node.y = spot.y;
  });
}

/** Replaces the fills with one image. The shape, its children and its other effects stay live. */
async function bakeFills(node, holder) {
  var rect = figma.createRectangle();
  holder.appendChild(rect);
  rect.resize(Math.max(0.01, node.width), Math.max(0.01, node.height));
  rect.fills = node.fills.map(function (paint) {
    if (paint.type !== 'SHADER') return paint;
    return {
      type: 'SHADER', id: paint.id, properties: paint.properties,
      visible: paint.visible, opacity: paint.opacity, blendMode: paint.blendMode
    };
  });
  await matchVariableModes(rect, node.resolvedVariableModes);
  var out = await exportPng(rect, 1);
  rect.remove();
  node.fills = [await loadedImageFill(out.bytes, holder)];
}

/** Swaps a layer for its 1x image. It is rendered in the holder, where no parent clips it. */
async function bakeLayer(node, holder) {
  var parent = node.parent;
  var modes = node.resolvedVariableModes;
  var x = node.x;
  var y = node.y;
  var rect = figma.createRectangle();
  parent.insertChild(parent.children.indexOf(node), rect);
  holder.appendChild(node);
  node.x = x;
  node.y = y;
  await matchVariableModes(node, modes);

  var bounds = node.absoluteRenderBounds;
  if (!bounds) {
    rect.remove();
    node.remove();
    return;
  }
  var out = await exportPng(node, 1);
  rect.resize(Math.max(0.01, bounds.width), Math.max(0.01, bounds.height));
  rect.x = bounds.x - holder.absoluteTransform[0][2];
  rect.y = bounds.y - holder.absoluteTransform[1][2];
  rect.fills = [await loadedImageFill(out.bytes, holder)];
  if (node.blendMode !== 'PASS_THROUGH') rect.blendMode = node.blendMode;
  if (node.isMask) {
    rect.isMask = true;
    rect.maskType = node.maskType;
  }
  node.remove();
}

/**
 * An export leaves out an image that Figma has not finished loading. This waits until a small
 * export of the image differs from an empty one.
 */
async function loadedImageFill(bytes, holder) {
  var fill = imageFill(bytes);
  var probe = figma.createRectangle();
  try {
    holder.appendChild(probe);
    probe.resize(64, 64);
    probe.fills = [];
    var empty = figma.base64Encode(await probe.exportAsync({ format: 'PNG', useAbsoluteBounds: true }));
    probe.fills = [fill];
    var deadline = Date.now() + 15000;
    while (Date.now() < deadline) {
      var now = figma.base64Encode(await probe.exportAsync({ format: 'PNG', useAbsoluteBounds: true }));
      if (now !== empty) return fill;
      await new Promise(function (resolve) { setTimeout(resolve, 50); });
    }
  } finally {
    probe.remove();
  }
  throw new Error('A shader image did not load');
}

/** A layer moved out of its parent loses the variable modes it inherited there. */
async function matchVariableModes(node, modes) {
  var ids = Object.keys(modes || {});
  for (var i = 0; i < ids.length; i++) {
    if ((node.resolvedVariableModes || {})[ids[i]] === modes[ids[i]]) continue;
    var collection = await figma.variables.getVariableCollectionByIdAsync(ids[i]);
    if (collection) node.setExplicitVariableModeForCollection(collection, modes[ids[i]]);
  }
}

async function loadFonts(root) {
  var texts = root.type === 'TEXT' ? [root] : 'findAllWithCriteria' in root ? root.findAllWithCriteria({ types: ['TEXT'] }) : [];
  var loads = {};
  texts.forEach(function (text) {
    if (!text.characters.length) return;
    text.getRangeAllFontNames(0, text.characters.length).forEach(function (font) {
      var key = font.family + '/' + font.style;
      if (!loads[key]) loads[key] = figma.loadFontAsync(font).catch(function () {});
    });
  });
  await Promise.all(Object.keys(loads).map(function (key) { return loads[key]; }));
}

// --- Image layer

/** The image is stretched to the node's size, so a capped render keeps its place. */
function buildImageLayer(image, parent, index, name) {
  var rect = figma.createRectangle();
  parent.insertChild(index, rect);
  rect.resize(Math.max(0.01, image.width), Math.max(0.01, image.height));
  rect.fills = [image.fill];
  placeAt(rect, image.x, image.y);
  rect.name = name + ' (render)';
  writeRole(rect, 'render');
  return rect;
}

// --- Pairing

/** Auto layout would resize around a group, so the pair goes into a frame of the same size. */
function makeFramePair(node) {
  var parent = node.parent;
  var index = parent.children.indexOf(node);
  var box = node.absoluteBoundingBox;
  var t = node.absoluteTransform;
  var absolute = node.layoutPositioning === 'ABSOLUTE';
  var align = node.layoutAlign;
  var grow = node.layoutGrow;
  var constraints = node.constraints;

  var frame = figma.createFrame();
  frame.fills = [];
  frame.clipsContent = false;
  frame.resizeWithoutConstraints(Math.max(0.01, box.width), Math.max(0.01, box.height));
  parent.insertChild(index, frame);
  if (absolute) {
    frame.layoutPositioning = 'ABSOLUTE';
    placeAt(frame, box.x, box.y);
    if (constraints) frame.constraints = constraints;
  } else {
    frame.layoutAlign = align;
    frame.layoutGrow = grow;
  }
  frame.appendChild(node);
  node.relativeTransform = [
    [t[0][0], t[0][1], t[0][2] - box.x],
    [t[1][0], t[1][1], t[1][2] - box.y]
  ];
  return frame;
}

function makePair(node) {
  var parent = node.parent;
  var inAutoLayout = 'layoutMode' in parent && parent.layoutMode !== 'NONE';
  var pair = inAutoLayout
    ? makeFramePair(node)
    : figma.group([node], parent, parent.children.indexOf(node));
  pair.name = node.name;
  writeRole(pair, 'pair');
  writeRole(node, 'original');
  return pair;
}

/** Renders one target. Returns its pair and the scale used, or null when nothing is visible. */
async function rasterize(target, requested, hide) {
  var existing = isRenderPair(target);
  var original = existing ? childWithRole(target, 'original') : target;
  var wasVisible = original.visible;
  original.visible = true;

  var image;
  try {
    image = await renderImage(original, requested);
  } finally {
    if (!image) original.visible = wasVisible;
  }
  if (!image) return null;

  var pair = existing ? target : makePair(original);
  var old = childWithRole(pair, 'render');
  var layer = buildImageLayer(image, pair, pair.children.indexOf(original) + 1, original.name);
  if ('blendMode' in original && original.blendMode !== 'PASS_THROUGH') layer.blendMode = original.blendMode;
  if (old) old.remove();
  original.visible = !hide;
  return { pair: pair, scale: image.scale };
}

// --- Run

async function main() {
  var targets = collectTargets(figma.currentPage.selection.slice());
  if (targets.length === 0) {
    figma.notify('Select at least one layer');
    return;
  }

  var scale = parseInt(resolution, 10) || 2;
  var done = [];
  var skipped = [];

  for (var i = 0; i < targets.length; i++) {
    var target = targets[i];
    var name = target.name;
    showProgress('Rendering ' + name, i, targets.length);
    await yieldToUI();
    try {
      var reason = isRenderPair(target) ? null : skipReason(target);
      var out = reason ? null : await rasterize(target, scale, hideOriginals);
      if (out) done.push(out.pair);
      else skipped.push(name + ': ' + (reason || 'Nothing visible to render'));
    } catch (e) {
      skipped.push(name + ': ' + ((e && e.message) || e));
    }
  }

  if (done.length) figma.currentPage.selection = done;
  var summary = 'Rendered ' + done.length + ' layer(s)';
  if (skipped.length) {
    console.warn(skipped.join('\n'));
    summary += ', skipped ' + skipped.length + '. ' + skipped[0];
  }
  figma.notify(summary);
}

codefigRunOpBegin();
main()
  .catch(function (e) {
    figma.notify('Rasterize failed: ' + ((e && e.message) || e), { error: true });
    console.error(e);
  })
  .then(finishCodefigRunProgress);
