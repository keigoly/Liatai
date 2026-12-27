// src/utils/folderWords.ts
// フォルダの中のワードを、別のフォルダへ移す純粋関数

import { FOLDER_WORD_LIMIT } from '../constants/index.ts';
import type { FolderItem, RegisteredItem } from '../types/index';

/** このフォルダに、あと何件入るか。 */
export const roomIn = ({ items }: FolderItem): number => Math.max(0, FOLDER_WORD_LIMIT - items.length);

/**
 * words を、並びのまま、移動先の一番上へ移す。移動元か移動先が無くなっていた時と、入りきらない時は、元のまま返す。
 * 移動元から外すのと移動先へ足すのは、1 回で行う（分けると、間の状態が「消した」として、ほかのデバイスへ伝わる）。
 */
export const moveWords = (folders: FolderItem[], fromId: string, toId: string, words: RegisteredItem[]): FolderItem[] => {
  const target = folders.find(({ id }) => id === toId);
  if (!target || roomIn(target) < words.length || !folders.some(({ id }) => id === fromId)) return folders;
  const movedIds = new Set(words.map(({ id }) => id));
  const others = ({ items }: FolderItem) => items.filter(({ id }) => !movedIds.has(id));
  return folders.map((folder) => {
    if (folder.id === toId) return { ...folder, items: [...words, ...others(folder)] };
    if (folder.id === fromId) return { ...folder, items: others(folder) };
    return folder;
  });
};
