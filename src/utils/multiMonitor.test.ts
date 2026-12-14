import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildStandalonePaneUrl,
  clampFloatingPortalRect,
  computeDetachedWindowFeatures,
  createInitialMultiMonitorState,
  multiMonitorReducer,
  parseStandalonePaneFromSearch,
  resolveMultiMonitorGridSpec,
} from './multiMonitor';

test('resolveMultiMonitorGridSpec computes deterministic CSS Grid templates for all 4 presets', () => {
  const allVisible = { council: true, mybook: true, terminal: true };

  const deck = resolveMultiMonitorGridSpec('command-deck', null, allVisible);
  assert.equal(deck.gridTemplateAreas, '"council mybook" "terminal terminal"');
  assert.deepEqual(deck.visiblePanes, ['council', 'mybook', 'terminal']);

  const cols = resolveMultiMonitorGridSpec('equal-columns', null, allVisible);
  assert.equal(cols.gridTemplateColumns, 'repeat(3, minmax(0, 1fr))');
  assert.equal(cols.gridTemplateAreas, '"council mybook terminal"');

  const focus = resolveMultiMonitorGridSpec('council-focus', null, allVisible);
  assert.equal(focus.gridTemplateAreas, '"council mybook" "council terminal"');

  const split = resolveMultiMonitorGridSpec('split-dual', null, allVisible);
  assert.equal(split.gridTemplateAreas, '"mybook council" "mybook terminal"');
});

test('resolveMultiMonitorGridSpec handles maximized pane and 2-pane/1-pane visibility cleanly', () => {
  const allVisible = { council: true, mybook: true, terminal: true };
  const maxTerm = resolveMultiMonitorGridSpec('command-deck', 'terminal', allVisible);
  assert.equal(maxTerm.gridTemplateColumns, '1fr');
  assert.equal(maxTerm.gridTemplateAreas, '"terminal"');
  assert.deepEqual(maxTerm.visiblePanes, ['terminal']);

  const twoPanes = resolveMultiMonitorGridSpec('equal-columns', null, {
    council: true,
    mybook: false,
    terminal: true,
  });
  assert.equal(twoPanes.gridTemplateAreas, '"council terminal"');
  assert.deepEqual(twoPanes.visiblePanes, ['council', 'terminal']);
});

test('multiMonitorReducer detaches, brings to front, re-docks, and protects last visible pane', () => {
  let state = createInitialMultiMonitorState({ width: 1440, height: 900 });
  assert.equal(state.panes.terminal.detachMode, 'docked');

  state = multiMonitorReducer(state, {
    type: 'DETACH_PANE',
    paneId: 'terminal',
    mode: 'window-portal',
    timestamp: 1000,
  });
  assert.equal(state.panes.terminal.detachMode, 'window-portal');
  assert.equal(state.panes.terminal.lastDetachedAt, 1000);

  state = multiMonitorReducer(state, {
    type: 'DETACH_PANE',
    paneId: 'mybook',
    mode: 'floating-portal',
    timestamp: 2000,
    viewport: { width: 1440, height: 900 },
  });
  assert.equal(state.panes.mybook.detachMode, 'floating-portal');
  assert.ok(state.panes.mybook.zIndex > state.panes.terminal.zIndex);

  const prevTermZ = state.panes.terminal.zIndex;
  state = multiMonitorReducer(state, { type: 'BRING_TO_FRONT', paneId: 'terminal' });
  assert.ok(state.panes.terminal.zIndex > prevTermZ);

  state = multiMonitorReducer(state, { type: 'REDOCK_ALL' });
  assert.equal(state.panes.council.detachMode, 'docked');
  assert.equal(state.panes.mybook.detachMode, 'docked');
  assert.equal(state.panes.terminal.detachMode, 'docked');

  // Cannot hide all 3 panes — last remaining pane stays visible
  state = multiMonitorReducer(state, { type: 'TOGGLE_VISIBLE', paneId: 'mybook' });
  state = multiMonitorReducer(state, { type: 'TOGGLE_VISIBLE', paneId: 'terminal' });
  state = multiMonitorReducer(state, { type: 'TOGGLE_VISIBLE', paneId: 'council' });
  assert.equal(state.panes.council.visible, true);
});

test('computeDetachedWindowFeatures and clampFloatingPortalRect stay within bounds', () => {
  const councilFeatures = computeDetachedWindowFeatures('council', {
    availWidth: 1920,
    availHeight: 1080,
    availLeft: 0,
    availTop: 0,
  });
  assert.ok(councilFeatures.includes('popup=yes'));
  assert.ok(councilFeatures.includes('width=960'));
  assert.ok(councilFeatures.includes('left=40'));

  const clamped = clampFloatingPortalRect(
    { x: -500, y: 9999, width: 2000, height: 1500 },
    { width: 1280, height: 720 }
  );
  assert.equal(clamped.x, 12);
  assert.ok(clamped.width <= 1256);
  assert.ok(clamped.height <= 660);
  assert.ok(clamped.y >= 48);
});

test('standalone monitor URL helpers parse and build valid pane URLs', () => {
  assert.equal(parseStandalonePaneFromSearch('?autostart=1&standalone=1&pane=terminal'), 'terminal');
  assert.equal(parseStandalonePaneFromSearch('?standalone=true&pane=council'), 'council');
  assert.equal(parseStandalonePaneFromSearch('?standalone=1&pane=unknown'), null);
  assert.equal(parseStandalonePaneFromSearch('?view=Dashboard'), null);

  const built = buildStandalonePaneUrl('http://localhost:3000/?view=Multi-Monitor', 'mybook');
  assert.equal(built, 'http://localhost:3000/?autostart=1&standalone=1&pane=mybook');
});
