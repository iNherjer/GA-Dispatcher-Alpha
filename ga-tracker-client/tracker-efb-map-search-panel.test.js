'use strict';
const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), vm = require('node:vm');

// The EFB header scrolls its own content, so a panel inside it is cut off at its lower edge
// (field test 26.12.2026). In the EFB the open panel must lie on the map table; the web keeps it in the header.
function open(efb, { scale = 1, width = 640, height = 740 } = {}) {
  const nodes = {}, headerClasses = new Set();
  const rect = (left, top, w, h) => () => ({ left, top, right: left + w, bottom: top + h, width: w, height: h });
  function element() {
    const node = { style: {}, hidden: false, children: [], value: '', parentNode: null, setAttribute() {}, addEventListener() {}, focus() {}, select() {},
      classList: { toggle() {} }, contains(target) { return target === node || node.children.some(child => child.contains(target)); },
      appendChild(child) { if (child.parentNode) child.parentNode.children = child.parentNode.children.filter(item => item !== child); child.parentNode = node; node.children.push(child); if (child.id) nodes[child.id] = child; } };
    return node;
  }
  const overlay = nodes.mapTableOverlay = element(); overlay.offsetWidth = width; overlay.offsetHeight = height;
  overlay.getBoundingClientRect = rect(0, 0, width * scale, height * scale);
  const header = { classList: { toggle: (name, on) => on ? headerClasses.add(name) : headerClasses.delete(name) }, getBoundingClientRect: rect(0, 0, width * scale, 43 * scale) };
  nodes.mapSearchWrap = element();
  const button = nodes.mapSearchBtn = element(); button.closest = () => header; button.getBoundingClientRect = rect(8 * scale, 6 * scale, 30 * scale, 30 * scale);
  const document = { body: { classList: { contains: name => efb && name === 'ga-efb-tracker-host' } }, getElementById: id => nodes[id] || null, createElement: element, addEventListener() {} };
  const window = { addEventListener() {} };
  vm.runInNewContext(fs.readFileSync(__dirname + '/efb-web-assets/map-search.js', 'utf8'),
    { window, document, setTimeout, clearTimeout, Promise, fetch: async () => ({ ok: false }), console });
  window.gaToggleMapSearch();
  return { nodes, headerClasses, panel: nodes.mapSearchPanel, list: nodes.mapSearchResults };
}

test('EFB: the open search panel leaves the scrolling header and stays inside the map table', () => {
  for (const scale of [1, 1.5]) for (const [width, height] of [[640, 740], [300, 380]]) {
    const { nodes, panel, list } = open(true, { scale, width, height });
    assert.equal(panel.parentNode, nodes.mapTableOverlay);
    const px = key => parseFloat(panel.style[key]);
    assert.ok(Math.abs(px('top') - 42) < 0.01, 'logical pixels, independent of the scale');
    assert.ok(px('left') >= 8 && px('left') + px('width') <= width - 8);
    assert.ok(px('top') + 73 + parseFloat(list.style.maxHeight) <= height);
  }
});
test('web: the search panel stays in the header and is not positioned by script', () => {
  const { nodes, panel } = open(false);
  assert.equal(panel.parentNode, nodes.mapSearchWrap);
  assert.deepEqual({ ...panel.style }, {});
});
