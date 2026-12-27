// 更新内容の画面: 版の番号と中身がそろっているか、どの分を見せるか
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { RELEASE_NOTES, unseenNotes } from '../src/i18n/releaseNotes.ts';

const versionIn = (file: string): string => JSON.parse(readFileSync(new URL(`../${file}`, import.meta.url), 'utf-8')).version;

test('一番上の更新内容は、いまの版の分になっている', () => {
  assert.equal(RELEASE_NOTES[0].version, versionIn('public/manifest.json'));
  assert.equal(versionIn('package.json'), versionIn('public/manifest.json'));
});

test('どの版にも、日本語と英語の両方で中身がある', () => {
  for (const { version, items } of RELEASE_NOTES) {
    assert.ok(items.length > 0, version);
    for (const { ja, en } of items) {
      for (const text of [ja.title, ja.text, en.title, en.text]) assert.notEqual(text.trim(), '', version);
    }
  }
});

const seenUpTo = (seen: string | null) =>
  unseenNotes(['2.10.0', '2.0.1', '2.0.0'].map(version => ({ version })), seen).map(({ version }) => version);

test('まだ一度も見ていなければ、全部を見せる', () => {
  assert.deepEqual(seenUpTo(null), ['2.10.0', '2.0.1', '2.0.0']);
});

test('前に見た版より新しい分だけを見せる（番号は、文字ではなく数の大きさで比べる）', () => {
  assert.deepEqual(seenUpTo('2.0.0'), ['2.10.0', '2.0.1']);
  assert.deepEqual(seenUpTo('2.9.0'), ['2.10.0']);
  assert.deepEqual(seenUpTo('2.10.0'), []);
});
