// Frame or auto layout selected
// @DOC_START
// # Wraps the selection in a frame or auto layout, unwraps such frames, or removes auto layout
//
// ## Overview
//
// Choose the container kind (plain frame or auto layout), whether to add/wrap or remove/unwrap,
// and whether remove walks descendants.
//
// ### Actions
//
// - **Wrap in frame**: every selected node gets a plain frame wrapper, including nodes that are
//   already frames.
// - **Wrap in auto layout**: every selected node gets a new auto-layout frame wrapper, including
//   nodes that are already frames or auto layout.
// - **Remove auto layout**: sets layout mode to none. With **Recursively** off, only the selection;
//   on, the selection and all descendants.
// - **Unwrap frame**: removes wrapper frames (plain frames without auto layout or fills; always
//   unwraps frames tagged by this script).
//
// ## Configuration options
//
// Controls match the Configuration UI. The code key is shown under each label for Source edits.
//
// | Control | Description |
// | --- | --- |
// | **Wrapper type**<br>`wrapperType` | `frame` or `autoLayout`. |
// | **Remove selected type**<br>`removeSelectedType` | Off adds or wraps. On removes auto layout or unwraps frames. |
// | **Recursively**<br>`recursively` | Remove only. Off = top-level selection; on = selection and all descendants. |
// @DOC_END

// @UI_CONFIG_START
var wrapperType = 'frame';
var removeSelectedType = false;
var recursively = true;
// @UI_CONFIG_END

// @PANEL_START
var __codefigPanel = {
  blocks: [
    { type: "paragraph", attachTo: "next", text: "Action and scope." },
    { key: "wrapperType", type: "select", options: ["frame", "autoLayout"] },
    { key: "removeSelectedType", type: "boolean" },
    { key: "recursively", type: "boolean", showWhen: { removeSelectedType: "true" } }
  ]
};
// @PANEL_END

var WRAPPER_PLUGIN_KEY = 'codefigWrapper';

function hasBounds(node) {
  return 'x' in node && 'y' in node && 'width' in node && 'height' in node;
}

function collectDescendants(nodes) {
  var out = [];
  function go(n) {
    out.push(n);
    if ('children' in n) {
      for (var i = 0; i < n.children.length; i++) go(n.children[i]);
    }
  }
  for (var i = 0; i < nodes.length; i++) go(nodes[i]);
  return out;
}

function collectCandidates(selection, recursively) {
  var list = recursively ? collectDescendants(selection) : selection.slice();
  return list.filter(hasBounds);
}

function nodeDepth(node) {
  var d = 0;
  var p = node.parent;
  while (p && p.type !== 'DOCUMENT') {
    d++;
    p = p.parent;
  }
  return d;
}

function sortDeepestFirst(nodes) {
  return nodes.slice().sort(function (a, b) { return nodeDepth(b) - nodeDepth(a); });
}

function sortShallowestFirst(nodes) {
  return nodes.slice().sort(function (a, b) { return nodeDepth(a) - nodeDepth(b); });
}

function wrapInFrame(target, isAutoLayout) {
  var parent = target.parent;
  if (!parent) return;
  var indexInParent = parent.children.indexOf(target);
  var frame = figma.createFrame();
  frame.resizeWithoutConstraints(target.width, target.height);
  frame.x = target.x;
  frame.y = target.y;
  frame.fills = [];
  if (isAutoLayout) {
    frame.layoutMode = 'HORIZONTAL';
    frame.counterAxisSizingMode = 'AUTO';
    frame.primaryAxisSizingMode = 'AUTO';
    frame.itemSpacing = 8;
    frame.paddingLeft = frame.paddingRight = frame.paddingTop = frame.paddingBottom = 0;
    frame.setPluginData(WRAPPER_PLUGIN_KEY, 'autoLayout');
  } else {
    frame.layoutMode = 'NONE';
    frame.setPluginData(WRAPPER_PLUGIN_KEY, 'frame');
  }
  if ('layoutAlign' in target && 'layoutAlign' in frame) frame.layoutAlign = target.layoutAlign;
  if ('layoutGrow' in target && 'layoutGrow' in frame) frame.layoutGrow = target.layoutGrow;
  if ('layoutPositioning' in target && 'layoutPositioning' in frame) frame.layoutPositioning = target.layoutPositioning;
  parent.insertChild(indexInParent, frame);
  frame.appendChild(target);
  target.x = 0;
  target.y = 0;
}

function unwrapFrame(frame) {
  var parent = frame.parent;
  if (!parent || !('children' in frame)) return;
  var indexInParent = parent.children.indexOf(frame);
  var children = frame.children.slice();
  var dx = frame.x;
  var dy = frame.y;
  var parentIsAutoLayout = 'layoutMode' in parent && parent.layoutMode !== 'NONE';
  for (var i = 0; i < children.length; i++) {
    var c = children[i];
    parent.insertChild(indexInParent + i, c);
    if (parentIsAutoLayout && 'layoutAlign' in frame && 'layoutAlign' in c) c.layoutAlign = frame.layoutAlign;
    if (parentIsAutoLayout && 'layoutGrow' in frame && 'layoutGrow' in c) c.layoutGrow = frame.layoutGrow;
    if (parentIsAutoLayout && 'layoutPositioning' in frame && 'layoutPositioning' in c) c.layoutPositioning = frame.layoutPositioning;
    if (!parentIsAutoLayout && hasBounds(c)) {
      c.x = c.x + dx;
      c.y = c.y + dy;
    }
  }
  frame.remove();
}

function canUnwrap(frame) {
  var tag = frame.getPluginData(WRAPPER_PLUGIN_KEY);
  if (tag === 'frame' || tag === 'autoLayout') return true;
  if ('layoutMode' in frame && frame.layoutMode !== 'NONE') return false;
  if (frame.fills && frame.fills.length > 0) return false;
  return true;
}

function removeAutoLayoutFromNode(node) {
  if (!hasBounds(node) || !('layoutMode' in node) || node.layoutMode === 'NONE') return;
  if (node.type !== 'FRAME' && node.type !== 'COMPONENT' && node.type !== 'INSTANCE') return;
  if (node.layoutMode === 'HORIZONTAL' && 'layoutWrap' in node && node.layoutWrap === 'WRAP' && 'children' in node) {
    var children = node.children.slice();
    var saved = [];
    for (var c = 0; c < children.length; c++) {
      var child = children[c];
      if (hasBounds(child)) saved.push({ node: child, x: child.x, y: child.y });
    }
    node.layoutWrap = 'NO_WRAP';
    node.layoutMode = 'NONE';
    for (var s = 0; s < saved.length; s++) {
      saved[s].node.x = saved[s].x;
      saved[s].node.y = saved[s].y;
    }
  } else {
    node.layoutMode = 'NONE';
  }
}

function removeAutoLayoutRecursive(nodes) {
  var all = collectDescendants(nodes);
  var withLayout = all.filter(function (n) {
    return hasBounds(n) && 'layoutMode' in n && n.layoutMode !== 'NONE';
  });
  var sorted = sortShallowestFirst(withLayout);
  for (var i = 0; i < sorted.length; i++) {
    removeAutoLayoutFromNode(sorted[i]);
  }
}

// --- Run

var sel = figma.currentPage.selection;
if (sel.length === 0) {
  figma.notify('Select at least one node');
} else {
  var action = wrapperType === 'frame' && !removeSelectedType ? 'wrapFrame' :
               wrapperType === 'frame' && removeSelectedType ? 'unwrapFrame' :
               wrapperType === 'autoLayout' && !removeSelectedType ? 'wrapAutoLayout' : 'removeAutoLayout';
  var useRecursive = (action === 'unwrapFrame') ? true : (removeSelectedType ? recursively : false);
  var candidates = collectCandidates(sel, useRecursive);

  if (action === 'removeAutoLayout') {
    if (recursively) {
      removeAutoLayoutRecursive(sel);
    } else {
      for (var r = 0; r < sel.length; r++) {
        removeAutoLayoutFromNode(sel[r]);
      }
    }
    figma.notify('Removed auto layout from selection' + (recursively ? ' (recursive)' : ''));
  } else {
    var targets;
    if (action === 'wrapFrame' || action === 'wrapAutoLayout') {
      targets = sortDeepestFirst(candidates);
    } else if (action === 'unwrapFrame') {
      targets = candidates.filter(function (n) { return n.type === 'FRAME' && canUnwrap(n); });
      targets = sortDeepestFirst(targets);
    } else {
      targets = candidates;
    }
    var count = 0;
    for (var j = 0; j < targets.length; j++) {
      var target = targets[j];
      if (action === 'wrapFrame') {
        wrapInFrame(target, false);
        count++;
      } else if (action === 'wrapAutoLayout') {
        wrapInFrame(target, true);
        count++;
      } else if (action === 'unwrapFrame') {
        unwrapFrame(target);
        count++;
      }
    }
    if (action === 'wrapFrame') figma.notify('Framed ' + count + ' item(s)');
    else if (action === 'wrapAutoLayout') figma.notify('Added auto layout to ' + count + ' item(s)');
    else if (action === 'unwrapFrame') figma.notify('Unwrapped ' + count + ' frame(s)');
  }
}
