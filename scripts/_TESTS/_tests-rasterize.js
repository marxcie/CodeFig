// Tests: rasterize layers
// @DOC_START
// # Tests: rasterize layers
// In-Figma spec for `rasterize-layers`. Not shipped (`_` prefix).
//
// Run with `npm run test:figma -- rasterize`. Cases need a file whose name contains
// `codefig-test`.
// @DOC_END

@import { testBegin, itInTestFile, expect, testFinish, withScratchPage } from "@Test Harness"
@import { rasterize, childWithRole, isRenderPair } from "Rasterize layers"
@import { yieldToUI } from "@Core Library"

function makeShadowed(parent, width, height) {
  var frame = figma.createFrame();
  parent.appendChild(frame);
  frame.resize(width, height);
  frame.x = 100;
  frame.y = 50;
  frame.effects = [{ type: 'DROP_SHADOW', color: { r: 0, g: 0, b: 0, a: 0.5 }, offset: { x: 0, y: 10 }, radius: 20, spread: 0, visible: true, blendMode: 'NORMAL' }];
  return frame;
}

async function imagePixels(rect) {
  return figma.getImageByHash(rect.fills[0].imageHash).getSizeAsync();
}

testBegin('rasterize');

(async function () {
  try {
    await itInTestFile('pairs the original with an image at its render bounds', async function () {
      await withScratchPage(async function (page) {
        var frame = makeShadowed(page, 200, 100);
        var bounds = frame.absoluteRenderBounds;
        var pair = (await rasterize(frame, 2, true)).pair;
        var render = childWithRole(pair, 'render');

        expect(pair.type).toBe('GROUP');
        expect(isRenderPair(pair)).toBe(true);
        expect(frame.visible).toBe(false);
        expect(Math.round(render.absoluteBoundingBox.x)).toBe(Math.round(bounds.x));
        expect(Math.round(render.width)).toBe(Math.round(bounds.width));
        var pixels = await imagePixels(render);
        expect(Math.abs(pixels.width - bounds.width * 2) <= 2).toBe(true);
      });
    });

    await itInTestFile('refreshes in place instead of nesting', async function () {
      await withScratchPage(async function (page) {
        var frame = makeShadowed(page, 200, 100);
        var first = (await rasterize(frame, 1, true)).pair;
        var second = (await rasterize(first, 2, true)).pair;

        expect(second.id).toBe(first.id);
        expect(second.children.length).toBe(2);
      });
    });

    await itInTestFile('caps a large render at 4096 px and keeps the layer size', async function () {
      await withScratchPage(async function (page) {
        var frame = makeShadowed(page, 3000, 100);
        var bounds = frame.absoluteRenderBounds;
        var out = await rasterize(frame, 4, true);
        var render = childWithRole(out.pair, 'render');
        var pixels = await imagePixels(render);

        expect(render.type).toBe('RECTANGLE');
        expect(out.scale < 4).toBe(true);
        expect(pixels.width <= 4096).toBe(true);
        expect(Math.round(render.width)).toBe(Math.round(bounds.width));
      });
    });

    await itInTestFile('keeps an auto layout parent the same size', async function () {
      await withScratchPage(async function (page) {
        var parent = figma.createFrame();
        page.appendChild(parent);
        parent.layoutMode = 'VERTICAL';
        parent.primaryAxisSizingMode = 'AUTO';
        parent.counterAxisSizingMode = 'AUTO';
        var child = makeShadowed(parent, 200, 100);
        await yieldToUI();
        var before = [parent.width, parent.height];

        var pair = (await rasterize(child, 2, true)).pair;

        expect(pair.type).toBe('FRAME');
        expect([parent.width, parent.height]).toEqual(before);
      });
    });

    await itInTestFile('does not stretch a layer clipped by its parent', async function () {
      await withScratchPage(async function (page) {
        var parent = figma.createFrame();
        page.appendChild(parent);
        parent.resize(100, 100);
        var child = figma.createRectangle();
        parent.appendChild(child);
        child.resize(200, 100);
        var pair = (await rasterize(child, 1, true)).pair;
        var render = childWithRole(pair, 'render');
        var pixels = await imagePixels(render);

        expect(Math.abs(pixels.width - render.width) <= 1).toBe(true);
      });
    });
  } finally {
    testFinish();
  }
})();
