// 「新しいウィンドウで開く」のウィンドウの大きさのテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { NEW_WINDOW, PANES } from '../src/constants/index.ts';
import { newWindowSize, onTopSize, type Size } from '../src/utils/newWindowSize.ts';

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
