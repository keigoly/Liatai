// 「新しいウィンドウで開く」のウィンドウの大きさのテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { NEW_WINDOW, PANES } from '../src/constants/index.ts';
import { newWindowSize, onlyChanged, onTopSize, shapeToShow, type Size } from '../src/utils/newWindowSize.ts';

const MACBOOK: Size = { width: 1470, height: 956 };
const IPAD: Size = { width: 1116, height: 834 };
const WIDE: Size = { width: 2560, height: 1440 };
const SMALL: Size = { width: 1280, height: 720 };

/** 画面を count 個並べて、このディスプレイで最前面に開く時の大きさ */
const open = (count: number, screen: Size) => onTopSize(newWindowSize(count, 0, screen.height - 70), count, screen);
const share = ({ width, height }: Size, screen: Size) => (width * (height + NEW_WINDOW.ON_TOP_FRAME_PX)) / (screen.width * screen.height);

test('ふつうのウィンドウ: 1 画面は 420px、並んでいる時は並びごと入る幅', () => {
  assert.deepEqual(newWindowSize(1, 700, 853), { width: 420, height: 813 });
  assert.deepEqual(newWindowSize(2, 640, 853), { width: 720, height: 813 });
  assert.deepEqual(newWindowSize(2, 800, 853), { width: 800, height: 813 }, 'いまの幅の方が広ければ、その幅');
  assert.equal(newWindowSize(1, 420, 2000).height, 1200, '高いディスプレイでも 1200px まで');
});

test('最前面: 1 画面は、ふつうのウィンドウと同じ大きさで開く', () => {
  assert.deepEqual(onTopSize({ width: 420, height: 802 }, 1, MACBOOK), { width: 420, height: 802 });
  assert.deepEqual(open(1, WIDE), { width: 420, height: 1200 });
});

test('最前面: 並べた画面が隠れないように、高さを譲って幅を取る', () => {
  assert.deepEqual(open(2, MACBOOK), { width: 560, height: 593 });
  assert.deepEqual(open(3, MACBOOK), { width: 840, height: 384 });
  assert.deepEqual(open(2, IPAD), { width: 560, height: 381 });
  assert.deepEqual(open(2, WIDE), { width: 720, height: 1200 }, '面積が足りる時は、出したい大きさのまま');
});

test('最前面: 低くなりすぎる時は、幅も譲る（入りきらない画面は、右から隠れる）', () => {
  const four = open(4, MACBOOK);
  assert.deepEqual(four, { width: 878, height: 366 });
  assert.ok(four.width / 3 >= PANES.MIN_KEEP_PX && four.width / 4 < PANES.MIN_KEEP_PX);
});

test('最前面: どのディスプレイでも、枠を入れて面積の 4 分の 1 までに収まる', () => {
  for (const screen of [MACBOOK, IPAD, WIDE, SMALL]) {
    for (let count = 1; count <= PANES.MAX; count += 1) {
      const size = open(count, screen);
      assert.ok(share(size, screen) <= NEW_WINDOW.ON_TOP_AREA_RATIO, `${count} 画面 ${JSON.stringify(size)}`);
      assert.ok(size.width >= PANES.MIN_ADD_PX && size.height >= 366, `${count} 画面 ${JSON.stringify(size)}`);
    }
  }
});

test('最前面へ移す・戻す: 大きさと場所は、変わった所だけを渡す', () => {
  const placed = { left: 200, top: 100, width: 500, height: 700 };
  assert.deepEqual(onlyChanged(placed, { ...placed }), {}, '触っていなければ、何も渡さない');
  assert.deepEqual(onlyChanged({ ...placed, left: 0 }, placed), { left: 0 });
  assert.deepEqual(onlyChanged({ ...placed, width: 460, height: 520 }, placed), { width: 460, height: 520 });
  assert.deepEqual(onlyChanged({ left: 200, top: 100 }, placed), {}, '場所だけを渡す時は、大きさを見ない');
  assert.deepEqual(onlyChanged(placed), placed, '出した時の様子が無ければ、全部を渡す');
});

test('最前面から戻す: 大きさも場所も移せていたウィンドウは、最前面のウィンドウのあった所に出す', () => {
  const onTop = { left: 800, top: 100, width: 420, height: 700 };
  for (const state of ['minimized', 'normal'] as const) assert.deepEqual(shapeToShow(state, undefined, onTop), { state: 'normal', ...onTop });
  assert.deepEqual(shapeToShow('maximized', undefined, onTop), {}, '利用者が最大化してあれば、そのまま');
});

test('最前面から戻す: 最大化していた時や、小さく抑えられた時は、元の形へ戻す。大きさには触らない', () => {
  const onTop = { left: 0, top: 0, width: 1680, height: 548 };
  for (const before of ['maximized', 'normal', 'fullscreen'] as const) assert.deepEqual(shapeToShow('minimized', before, onTop), { state: before });
  assert.deepEqual(shapeToShow('maximized', 'maximized', onTop), {}, 'もう出してあれば、そのまま');
  assert.deepEqual(shapeToShow('normal', 'maximized', onTop), {}, '利用者が形を変えていれば、そのまま');
  assert.deepEqual(shapeToShow('normal', 'fullscreen', onTop), { state: 'fullscreen' }, '全画面は、しまう時に解けているので、入れ直す');
});
