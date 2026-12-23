// 枠の幅から、画面の幅と「＋」を出す時を決める計算のテスト
import test from 'node:test';
import assert from 'node:assert/strict';
import { PANES } from '../src/constants/index.ts';
import { frameToAdd, mostThatFit, pullPanes, restPanes, widestSidePanel, zoomFor, type PaneFit } from '../src/utils/paneLayout.ts';

const range = (from: number, to: number, step = 1) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
/** 枠をどこまでも広げられる時と、ウィンドウの幅が 1470・1430・1000px の時のサイドパネル */
const LIMITS = [Infinity, 962, 935, 648];
const COUNTS = range(1, PANES.MAX);
const toAdd = (count: number, limit = Infinity) => frameToAdd(count, limit, PANES);
/** 開いた時の並べ方 */
const open = (frame: number, count = 1, limit = Infinity): PaneFit =>
  ({ count, width: restPanes(frame, { count, width: Infinity }, toAdd(count, limit), PANES) });
const pull = (frame: number, from: PaneFit, limit = Infinity) => pullPanes(frame, from, toAdd(from.count, limit), PANES);
const rest = (frame: number, from: PaneFit, limit = Infinity) => restPanes(frame, from, toAdd(from.count, limit), PANES);
const gap = (frame: number, count: number, width: number) => frame - count * width;

test('「＋」に変わるのは、元の大きさの画面がもう 1 つ入る幅になった時', () => {
  assert.deepEqual(COUNTS.map((count) => toAdd(count)), [720, 1080, 1440, 1800, 2160, null]);
});

test('枠がそこまで広がらない時は、広げ切る少し手前で変わる。読めないほど細くなるなら、足せない', () => {
  assert.deepEqual([1, 2, 3].map((count) => toAdd(count, 935)), [720, 911, null]);
  assert.deepEqual([1, 2, 3].map((count) => toAdd(count, 962)), [720, 938, null]);
  assert.deepEqual([1, 2].map((count) => toAdd(count, 648)), [624, null]);
  assert.deepEqual([toAdd(1, 584), toAdd(1, 583), toAdd(1, 360)], [560, null, null]);
  // ディスプレイの幅が 1470px の時の、新しいウィンドウ
  assert.deepEqual([1, 2, 3, 4].map((count) => toAdd(count, 1470)), [720, 1080, 1440, null]);
});

test('引っ張る間、最初の画面は開いた時の幅のまま伸びない', () => {
  for (const start of [360, 400, 420, 450]) {
    for (const frame of range(start, 1400)) assert.equal(pull(frame, open(start)), start);
  }
});

test('「＋」に変わる幅で離した時は、いつもそれを置く場所が空いている', () => {
  for (const limit of LIMITS) {
    for (const count of COUNTS) {
      const needed = toAdd(count, limit);
      if (needed === null) continue;
      for (const start of range(count * PANES.MIN_KEEP_PX, needed)) {
        const from = open(start, count, limit);
        const released = gap(needed, count, rest(needed, from, limit));
        assert.ok(released >= PANES.ADD_PX - 0.001, `${count} つを ${start}px から ${needed}px へ引いて離すと、空きが ${released}px`);
        // 引っ張っている途中は、細い空きを画面で埋めていた分だけ狭いことがある
        const pulled = gap(needed, count, pull(needed, from, limit));
        assert.ok(pulled >= PANES.ADD_PX - PANES.MIN_GAP_PX, `${count} つを ${start}px から ${needed}px へ引く途中の空きが ${pulled}px`);
      }
    }
  }
});

test('足した直後の画面は、どれも読める幅があり、すぐに隠れもしない', () => {
  for (const limit of range(360, 3000, 5)) {
    for (const count of COUNTS) {
      const needed = toAdd(count, limit);
      if (needed === null) continue;
      assert.ok(open(needed, count + 1, limit).width >= PANES.MIN_ADD_PX);
      assert.ok(mostThatFit(needed, PANES) > count);
    }
  }
});

test('止まっている時の空きは、案内の文字が入る幅か、まったく無いかのどちらか', () => {
  for (const limit of LIMITS) {
    for (const count of COUNTS) {
      for (const frame of range(count * PANES.MIN_KEEP_PX, 2400)) {
        for (const { width } of [open(frame, count, limit), { width: rest(frame, { count, width: 360 }, limit) }]) {
          const space = gap(frame, count, width);
          assert.ok(Math.abs(space) < 0.001 || space >= PANES.MIN_GAP_PX, `${count} つ・${frame}px で空きが ${space}px`);
          // もう足せない時に、案内だけを残さない
          if (toAdd(count, limit) === null) assert.ok(Math.abs(space) < 0.001, `${count} つ・${frame}px で ${space}px 余る`);
        }
      }
    }
  }
});

test('開いた時は、450px までなら 1 つの画面で埋める。それより広い時は、残りが案内か「＋」になる', () => {
  assert.deepEqual([360, 420, 450, 477].map((frame) => open(frame).width), [360, 420, 450, 477]);
  assert.deepEqual([478, 600, 720, 935].map((frame) => open(frame, 1, 935).width), [450, 450, 450, 450]);
  // 2 つの時。3 つ目の「＋」が出る幅（911px）でも置く場所が残るように、広げるのは 419.5px まで
  assert.deepEqual([720, 800, 905, 935].map((frame) => open(frame, 2, 935).width), [360, 400, 419.5, 419.5]);
  // 足せない狭いウィンドウでは、空きを作らずに埋める
  assert.equal(open(515, 1, 515).width, 515);
});

test('途中で離しても、画面は伸びずに案内が残る。文字も入らない細さなら埋める', () => {
  const start = open(360);
  assert.equal(rest(420, start), 360);
  assert.equal(rest(719, start), 360);
  assert.equal(rest(388, start), 360);
  assert.equal(rest(387, start), 387);
});

test('狭める時は、離すまで幅を変えずに右端から隠れ、離すと残りの画面で分け合う', () => {
  const two = open(720, 2);
  assert.equal(pull(600, two), 360);
  assert.equal(rest(600, two), 300);
  // 1 画面より狭くなったら、その画面を枠に合わせる
  assert.equal(pull(400, open(440)), 400);
});

test('縮めて並べた画面は、広げると 360px まで戻り、そこから先が空く', () => {
  const small = open(600, 2);
  assert.deepEqual([600, 660, 720, 800].map((frame) => pull(frame, small)), [300, 330, 360, 360]);
});

test('もう足せない時は、引っ張った分だけ画面が広がる', () => {
  const six = open(2160, 6);
  assert.equal(pull(2400, six), 400);
  assert.equal(pull(1800, six), 360);
});

test('引っ張り始めた瞬間に、画面の幅が飛ばない', () => {
  for (const limit of LIMITS) {
    for (const count of COUNTS) {
      for (const start of range(count * PANES.MIN_KEEP_PX, 2400, 3)) {
        const settled = open(start, count, limit);
        for (const frame of [start - 1, start + 1]) {
          assert.ok(Math.abs(pull(frame, settled, limit) - settled.width) <= 1, `${count} つ・${start}px から ${frame}px へ`);
        }
      }
    }
  }
});

test('並べておけるのは、1 画面が 250px を切るまで', () => {
  assert.deepEqual([0, 360, 499, 500, 749, 750].map((frame) => mostThatFit(frame, PANES)), [1, 1, 1, 2, 2, 3]);
});

test('中身は、いつも 345px 以上の幅があるつもりで並ぶ。1 画面だけの時は縮めない', () => {
  for (const width of range(250, 450)) {
    const zoom = zoomFor({ count: 2, width }, PANES);
    assert.ok(zoom <= 1 && width / zoom >= PANES.MIN_LAYOUT_PX - 0.001);
    if (width >= PANES.MIN_LAYOUT_PX) assert.equal(zoom, 1);
  }
  assert.equal(zoomFor({ count: 1, width: 300 }, PANES), 1);
});

test('サイドパネルの上限の見込みが、実際に測った幅と合う', () => {
  // [ウィンドウ, 引っ張り切った時の中身, その時のページ側の幅]。Chrome 148 と 159 で測った値
  for (const [windowWidth, frame, page] of [[1470, 962, 489], [1430, 935, 476], [1300, 848, 426], [1100, 715, 359], [920, 595, 299], [800, 515, 259]]) {
    assert.equal(widestSidePanel(windowWidth, frame, page, 1), frame);
    // 引っ張り切る前（ページ側が広い時）から同じ値になる
    assert.equal(widestSidePanel(windowWidth, 360, page + frame - 360, 1), frame);
  }
  // タブを縦に並べている時は、ページ側に残す 200px が先に効く
  for (const [windowWidth, frame] of [[1230, 764], [1100, 634], [920, 454]]) assert.equal(widestSidePanel(windowWidth, frame, 200, 1), frame);
});

test('ページを拡大している時は、中身の幅がその分だけ小さい数になる', () => {
  // 幅 1430px のウィンドウで、682px のパネルの中身は 545px（125%）・454px（150%）になる
  assert.equal(widestSidePanel(1430, 545, 722, 1.25), 935 / 1.25);
  assert.equal(widestSidePanel(1430, 454, 722, 1.5), 935 / 1.5);
  // 150% では 720px まで広がらないので、広げ切る少し手前で「＋」に変わる
  const needed = toAdd(1, widestSidePanel(1430, 454, 722, 1.5)) ?? 0;
  assert.ok(needed > 590 && needed < 600, `${needed}`);
});
