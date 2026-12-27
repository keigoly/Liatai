// src/components/RegisteredPanel.tsx
import { useState, useEffect, useRef } from 'react';
import type { CSSProperties } from 'react';
import { useAutoAnimate } from '@formkit/auto-animate/react';
import type { RegisteredItem, FolderItem } from '../types';
import { useSyncedStorage } from '../hooks/useSyncedStorage';
import { FOLDER_WORD_LIMIT, STORAGE_KEYS } from '../constants/index';
import type { TranslationKey } from '../i18n/translations';
import { moveWords, roomIn } from '../utils/folderWords';
import { merge3Folders } from '../utils/syncMerge';
import { KebabMenu } from './common';

interface Props {
  t: (key: TranslationKey) => string;
  onSearch: (keyword: string) => void;
}

type SubTab = 'words' | 'folders';

const FOLDER_COLORS = [
  '#FF0000', // 赤 (0°)
  '#FF8000', // オレンジ (30°)
  '#FFD700', // 黄 (45°)
  '#80FF00', // 黄緑 (90°)
  '#00FF00', // 緑 (120°)
  '#00FF80', // エメラルド (150°)
  '#00FFFF', // シアン (180°)
  '#0080FF', // スカイブルー (210°)
  '#0000FF', // 青 (240°)
  '#8000FF', // 紫 (270°)
  '#FF00FF', // マゼンタ (300°)
  '#FF0080', // ローズ (330°)
];

/**
 * サブ色の重ね（パワプロのネームプレートと同じく **ちょうど半分** で分け、境目は **波線**）。
 * プレート自体はメイン色で塗り、その上にサブ色の面を重ねて clip-path で
 * 「波線から右側」だけを切り出す。波は高さ 1 周期の正弦。
 * % は幅・高さに追従し、振幅だけ px で固定するのでプレートが横に伸びても形が崩れない。
 */
const WAVE_AMP_PX = 8;
const WAVE_STEPS = 24;
const SUB_WAVE_CLIP = (() => {
  const pts: string[] = [];
  for (let i = 0; i <= WAVE_STEPS; i++) {
    const t = i / WAVE_STEPS;
    const dx = Math.sin(t * Math.PI * 2) * WAVE_AMP_PX;
    pts.push(`calc(50% ${dx >= 0 ? '+' : '-'} ${Math.abs(dx).toFixed(2)}px) ${(t * 100).toFixed(1)}%`);
  }
  pts.push('100% 100%', '100% 0');
  return `polygon(${pts.join(',')})`;
})();

/** プレートの地色（メイン）。サブ色はこの上に SubWave で重ねる。 */
const folderFill = (color: string): string => color || FOLDER_COLORS[0];

/** 丸い印は小さすぎて波線が見えないので、直線で半分に割る。 */
const folderDotFill = (color: string, subColor?: string): string => {
  const main = color || FOLDER_COLORS[0];
  return subColor ? `linear-gradient(90deg, ${main} 0 50%, ${subColor} 50% 100%)` : main;
};

/**
 * フォルダ名の肉付け。黄や水色のような明るい地色だと白文字が沈むので、
 * **地色に依存しない細い縁取り**を敷く。paint-order で縁を文字の下に描くため字が痩せない。
 * 3px（見た目の縁は約 1.5px）＝読めるが強調しすぎない境目。
 * サブ色の有無に関係なく常に当てる（単色でも黄・水色は同じ問題が起きるため）。
 */
const NAME_TEXT: CSSProperties = {
  paintOrder: 'stroke fill',
  WebkitTextStroke: '3px rgba(0,0,0,.38)',
  textShadow: '0 1px 2px rgba(0,0,0,.3)',
};

/** サブ色の重ね。波線から右側だけを見せる。サブ色が無ければ何も描かない。 */
const SubWave = ({ subColor }: { subColor?: string }) =>
  subColor ? (
    <span
      className="absolute inset-0 rounded-[inherit] pointer-events-none z-0"
      style={{ background: subColor, clipPath: SUB_WAVE_CLIP }}
    />
  ) : null;

const countText = (t: Props['t'], key: TranslationKey, n: number): string => t(key).replace('{n}', String(n));

interface MoveDialogProps {
  t: Props['t'];
  /** 移すワード。1 つ以上ある。 */
  words: RegisteredItem[];
  from: FolderItem;
  targets: FolderItem[];
  onMove: (targetId: string) => void;
  onClose: () => void;
}

/** ワードを別のフォルダへ移す小窓。移動先を選ぶと、確かめる画面に替わる。 */
const MoveDialog = ({ t, words, from, targets, onMove, onClose }: MoveDialogProps) => {
  const [targetId, setTargetId] = useState('');
  const fits = (folder: FolderItem) => words.length <= roomIn(folder);
  // 確かめている間に、ほかのデバイスで消えたり、いっぱいになったりした時は、選ぶ画面に戻る
  const target = targets.find(f => f.id === targetId && fits(f));
  const isMany = words.length > 1;

  /** 文の {words} の所に、移すワードを入れる。2 件以上の時は、件数を入れて、ワードは下に並べる。 */
  const sentence = (key: TranslationKey, wordClass: string) => {
    const [before, after] = t(key).split('{words}');
    return (
      <>
        {before}<span className={`font-bold ${wordClass}`}>{isMany ? countText(t, 'manyWords', words.length) : words[0].text}</span>{after}
        {isMany && <span className="block mt-1 line-clamp-2">{words.map(w => w.text).join(' / ')}</span>}
      </>
    );
  };

  return (
    <div className="fixed inset-0 z-[80] bg-black/85 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-200" onClick={onClose}>
      <div
        className="bg-[#16181c] border border-gray-700 rounded-xl p-5 w-full max-w-xs max-h-full overflow-y-auto scrollbar-hide shadow-2xl"
        onClick={e => e.stopPropagation()}
        style={{ animation: 'modalPopup 0.25s cubic-bezier(0.16, 1, 0.3, 1)' }}
      >
        {!target ? (
          <>
            <h3 className="font-bold text-base text-center text-white mb-1">{t('moveWords')}</h3>
            <p className="text-center text-xs text-gray-400 break-words mb-4">{sentence('chooseMoveTarget', 'text-[var(--theme-color)]')}</p>
            <div className="max-h-[250px] overflow-y-auto scrollbar-hide mb-4">
              {targets.map(f => (
                <button
                  key={f.id}
                  onClick={() => setTargetId(f.id)}
                  disabled={!fits(f)}
                  className="w-full flex items-center gap-3 px-4 py-3 text-sm text-white enabled:hover:bg-[var(--card-bg-color)] transition-colors border-b border-[var(--border-color)] disabled:opacity-40"
                >
                  <span className="w-4 h-4 rounded-full flex-shrink-0" style={{ background: folderDotFill(f.color, f.subColor) }} />
                  <span className="truncate font-medium">{f.name}</span>
                  <span className="ml-auto flex-shrink-0 text-[10px] text-gray-500">{fits(f) ? countText(t, 'wordCount', f.items.length) : countText(t, 'roomLeft', roomIn(f))}</span>
                </button>
              ))}
            </div>
            {!targets.every(fits) && <p className="text-[10px] text-gray-500 text-balance mb-4">{countText(t, 'folderLimit', FOLDER_WORD_LIMIT)}</p>}
            <button onClick={onClose} className="w-full py-2 rounded-full border border-gray-600 hover:bg-gray-800 transition-colors text-sm font-bold text-white">
              {t('cancel')}
            </button>
          </>
        ) : (
          <>
            <div className="flex justify-center mb-4">
              <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="var(--theme-color)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
              </svg>
            </div>
            <h3 className="font-bold text-base text-center text-white mb-3">{t('confirmMove')}</h3>
            <div className="bg-[#202327] rounded-lg p-3 mb-4 text-sm">
              <p className="text-gray-400 break-words mb-2">{sentence('movingWords', 'text-white')}</p>
              <div className="flex items-center gap-2 text-gray-400">
                <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: folderDotFill(from.color, from.subColor) }} />
                <span className="truncate">{from.name}</span>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-shrink-0 text-[var(--theme-color)]"><path d="M5 12h14M12 5l7 7-7 7" /></svg>
                <span className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: folderDotFill(target.color, target.subColor) }} />
                <span className="truncate text-white font-bold">{target.name}</span>
              </div>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setTargetId('')} className="flex-1 py-2 rounded-full border border-gray-600 hover:bg-gray-800 transition-colors text-sm font-bold text-white">
                {t('back')}
              </button>
              <button onClick={() => onMove(target.id)} className="flex-1 py-2 rounded-full bg-[var(--theme-color)] text-white font-bold hover:opacity-90 transition-opacity text-sm">
                {t('move')}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export const RegisteredPanel = ({ t, onSearch }: Props) => {
  const [activeTab, setActiveTab] = useState<SubTab>(() => {
    try {
      const saved = localStorage.getItem('sidestream_registered_panel_tab');
      return (saved === 'words' || saved === 'folders') ? saved : 'words';
    } catch { return 'words'; }
  });

  // --- 登録ワード ---
  // useState + localStorage 直書きだと **クラウドへ push されない**（SYNC_KEY_MAP に載っていても、
  // 実際に push/購読を行うのは useSyncedStorage）。そのため拡張で足した/消したワードが
  // 他デバイスへ伝わらず、逆にクラウド発の変更も再マウントするまで画面に出なかった。
  const [words, setWords] = useSyncedStorage<RegisteredItem[]>(STORAGE_KEYS.REGISTERED_WORDS, []);
  const [wordInput, setWordInput] = useState('');

  // --- フォルダ ---
  // ダミーフォルダ（テストフォルダ1〜6）は削除した。同期に載せると「フォルダが空の端末」で
  // 既定値として生成され、そのままクラウドへ push されて他デバイスへ流出するため
  // （元から `// TODO: リリース時にダミーデータを削除` が付いていた）。
  const [folders, setFolders] = useSyncedStorage<FolderItem[]>(STORAGE_KEYS.FOLDERS, []);

  const [selectedFolderId, _setSelectedFolderId] = useState<string | null>(() => {
    try {
      return localStorage.getItem('sidestream_selected_folder_id') || null;
    } catch { return null; }
  });
  const setSelectedFolderId = (value: string | null | ((prev: string | null) => string | null)) => {
    _setSelectedFolderId(prev => {
      const next = typeof value === 'function' ? value(prev) : value;
      try { if (next) localStorage.setItem('sidestream_selected_folder_id', next); else localStorage.removeItem('sidestream_selected_folder_id'); } catch { /* ignore */ }
      return next;
    });
  };

  const [modalData, setModalData] = useState<FolderItem | null>(null);
  // 編集画面に取り込んである、保存してあるフォルダ
  const [modalSource, setModalSource] = useState<FolderItem | null>(null);
  const [modalWordInput, setModalWordInput] = useState('');

  // ドラッグ用（フォルダ一覧のみ）
  const [draggedItemIndex, setDraggedItemIndex] = useState<number | null>(null);

  // 移動アニメーション用
  const [movedWordId, setMovedWordId] = useState<string | null>(null);
  // モーダル内ワード編集
  const [editingWordId, setEditingWordId] = useState<string | null>(null);
  const [editingWordText, setEditingWordText] = useState('');
  // 「一括で選択」で選んでいるワードの id。選んでいない時（ふだん）は null
  const [pickedIds, setPickedIds] = useState<string[] | null>(null);
  // 選んでいる間の、編集画面の高さ。行が低くなる分だけ縮むと、画面ごと上下に動くので、押した時の高さを保つ
  const modalRef = useRef<HTMLDivElement>(null);
  const [pickingHeight, setPickingHeight] = useState<number>();
  // 別のフォルダへ移そうとしているワードの id
  const [movingIds, setMovingIds] = useState<string[]>([]);

  // アニメーション
  const [listRef] = useAutoAnimate<HTMLDivElement>();

  useEffect(() => {
    localStorage.setItem('sidestream_registered_panel_tab', activeTab);
  }, [activeTab]);

  // 旧データの正規化（isPinned/items の欠落）。**変化が無ければ同じ配列を返す**ので、
  // 余計な state 更新＝余計な push を起こさない。初回マウントで 1 回だけ走る。
  const normalized = useRef(false);
  useEffect(() => {
    if (normalized.current) return;
    normalized.current = true;
    setWords(prev => prev.some(w => w.isPinned === undefined)
      ? prev.map(w => ({ ...w, isPinned: w.isPinned || false }))
      : prev);
    setFolders(prev => prev.some(f => f.items === undefined || f.isPinned === undefined)
      ? prev.map(f => ({ ...f, items: f.items || [], isPinned: f.isPinned || false }))
      : prev);
  }, [setWords, setFolders]);

  // --- ワード操作 ---
  const addWord = () => {
    if (!wordInput.trim()) return;
    const newWord: RegisteredItem = { id: crypto.randomUUID(), text: wordInput.trim(), isPinned: false };

    setWords(prev => {
      const pinned = prev.filter(w => w.isPinned);
      const unpinned = prev.filter(w => !w.isPinned);
      return [...pinned, newWord, ...unpinned];
    });
    setWordInput('');
  };

  const removeWord = (id: string) => {
    setWords(prev => prev.filter(w => w.id !== id));
  };

  const toggleWordPin = (id: string) => {
    setWords(prev => {
      const target = prev.find(w => w.id === id);
      if (!target) return prev;

      const newIsPinned = !target.isPinned;
      const updatedList = prev.map(w => w.id === id ? { ...w, isPinned: newIsPinned } : w);

      const pinned = updatedList.filter(w => w.isPinned);
      const unpinned = updatedList.filter(w => !w.isPinned);
      return [...pinned, ...unpinned];
    });
  };

  // --- フォルダ操作 ---
  const handleOpenCreateModal = () => {
    setModalData({ id: '', name: '', color: FOLDER_COLORS[0], items: [], isPinned: false });
    setModalWordInput('');
    setEditingWordId(null);
    setPickedIds(null);
  };

  const handleOpenEditModal = (folder: FolderItem) => {
    setModalSource(folder);
    setModalData(folder);
    setModalWordInput('');
    setEditingWordId(null);
    setPickedIds(null);
    setMovingIds([]);
  };

  // ★修正: フォルダ追加時、固定フォルダの下（通常フォルダの先頭）に追加
  const addFolder = () => {
    if (!modalData || !modalData.name.trim()) return;

    if (modalData.id === '') {
      // 新規作成
      const newFolder = { ...modalData, id: crypto.randomUUID(), name: modalData.name.trim() };
      setFolders(prev => {
        const pinned = prev.filter(f => f.isPinned);
        const unpinned = prev.filter(f => !f.isPinned);
        return [...pinned, newFolder, ...unpinned];
      });
    } else {
      // 編集保存
      setFolders(prev => prev.map(f => f.id === modalData.id ? modalData : f));
    }
    setModalData(null);
  };

  const addModalWord = () => {
    if (!modalData || !modalWordInput.trim()) return;
    if (modalData.items.length >= FOLDER_WORD_LIMIT) {
      alert(countText(t, 'folderLimit', FOLDER_WORD_LIMIT));
      return;
    }
    const newWord: RegisteredItem = { id: crypto.randomUUID(), text: modalWordInput.trim() };
    setModalData(prev => prev ? { ...prev, items: [...prev.items, newWord] } : null);
    setModalWordInput('');
  };

  const removeModalWord = (wordId: string) => {
    if (!modalData) return;
    setModalData(prev => prev ? { ...prev, items: prev.items.filter(w => w.id !== wordId) } : null);
  };

  // ワード変更: インライン編集を開始
  const startEditModalWord = (word: RegisteredItem) => {
    setEditingWordId(word.id);
    setEditingWordText(word.text);
  };

  // ワード変更: 確定
  const confirmEditModalWord = () => {
    if (!editingWordId || !editingWordText.trim() || !modalData) return;
    setModalData(prev => prev ? {
      ...prev,
      items: prev.items.map(w => w.id === editingWordId ? { ...w, text: editingWordText.trim() } : w),
    } : null);
    setEditingWordId(null);
    setEditingWordText('');
  };

  // ワード変更: キャンセル
  const cancelEditModalWord = () => {
    setEditingWordId(null);
    setEditingWordText('');
  };

  // 編集している間に、ほかのウィンドウやデバイスで同じフォルダが変わったら、編集中の内容と合わせる。
  // 開いた時の内容のまま「保存」すると、その間に移ってきたワードが消える
  const savedFolder = modalData?.id ? folders.find(f => f.id === modalData.id) : undefined;
  if (modalData && modalSource && savedFolder && savedFolder !== modalSource) {
    setModalSource(savedFolder);
    setModalData(merge3Folders([modalSource], [modalData], [savedFolder])[0]);
  }

  // 新しく作っている途中のフォルダと、編集している間にほかで消えたフォルダからは、移せない
  const moveTargets = savedFolder ? folders.filter(f => f !== savedFolder) : [];
  /** いま編集画面にあるワードを、表示の順に返す（選んだ後に、ほかのウィンドウで移ったワードは入らない）。 */
  const wordsOf = (ids: string[]) => modalData?.items.filter(w => ids.includes(w.id)) ?? [];
  const selected = pickedIds && moveTargets.length > 0 ? wordsOf(pickedIds) : null;
  const movingWords = savedFolder ? wordsOf(movingIds) : [];

  const startPicking = () => {
    setPickingHeight(modalRef.current?.offsetHeight);
    setPickedIds([]);
  };

  const togglePicked = (id: string) => {
    setPickedIds(prev => prev?.includes(id) ? prev.filter(x => x !== id) : [...(prev ?? []), id]);
  };

  const moveToFolder = (targetId: string) => {
    if (!modalData) return;
    setFolders(prev => moveWords(prev, modalData.id, targetId, movingWords));
    // 保存してあるワードは、フォルダから外れた時に、上の合わせる処理で編集画面からも外れる。ここでは、まだ保存していないワードを外す
    const isSaved = (word: RegisteredItem) => modalSource?.items.some(({ id }) => id === word.id);
    setModalData({ ...modalData, items: modalData.items.filter(w => isSaved(w) || !movingWords.includes(w)) });
    setMovingIds([]);
    setPickedIds(null);
  };

  const removeFolder = (id: string) => {
    if (confirm(t('confirmDeleteFolder'))) {
      setFolders(prev => prev.filter(f => f.id !== id));
      if (selectedFolderId === id) setSelectedFolderId(null);
    }
  };

  // ★修正: フォルダのピン留め切り替え（ソート処理を追加）
  const togglePin = (id: string) => {
    setFolders(prev => {
      const target = prev.find(f => f.id === id);
      if (!target) return prev;

      const newIsPinned = !target.isPinned;
      const updatedList = prev.map(f => f.id === id ? { ...f, isPinned: newIsPinned } : f);

      // 固定が上、未固定が下になるように並び替え
      const pinned = updatedList.filter(f => f.isPinned);
      const unpinned = updatedList.filter(f => !f.isPinned);
      return [...pinned, ...unpinned];
    });
  };

  const toggleFolder = (id: string) => {
    if (draggedItemIndex !== null) return;
    setSelectedFolderId(prev => prev === id ? null : id);
  };

  // --- フォルダドラッグ (単純な並び替え) ---
  const handleDragStart = (e: React.DragEvent, index: number) => {
    // 固定フォルダはドラッグ不可
    if (folders[index].isPinned) {
      e.preventDefault();
      return;
    }
    setDraggedItemIndex(index);
    e.dataTransfer.effectAllowed = "move";
  };

  const handleDragEnter = (index: number) => {
    if (draggedItemIndex === null || draggedItemIndex === index) return;

    // 固定フォルダゾーン（上部）にはドロップ不可（壁にする）
    if (folders[index].isPinned) return;

    setFolders(prev => {
      const newFolders = [...prev];
      const item = newFolders[draggedItemIndex];
      newFolders.splice(draggedItemIndex, 1);
      newFolders.splice(index, 0, item);
      return newFolders;
    });
    setDraggedItemIndex(index);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
  };

  const handleDragEnd = () => {
    setDraggedItemIndex(null);
  };

  // --- モーダル内ワード移動（上下ボタン） ---
  const moveModalWordUp = (index: number) => {
    if (index <= 0 || !modalData) return;
    const movedId = modalData.items[index].id;
    setModalData(prev => {
      if (!prev) return null;
      const newItems = [...prev.items];
      [newItems[index - 1], newItems[index]] = [newItems[index], newItems[index - 1]];
      return { ...prev, items: newItems };
    });
    setMovedWordId(movedId);
    setTimeout(() => setMovedWordId(null), 400);
  };

  const moveModalWordDown = (index: number) => {
    if (!modalData || index >= modalData.items.length - 1) return;
    const movedId = modalData.items[index].id;
    setModalData(prev => {
      if (!prev) return null;
      const newItems = [...prev.items];
      [newItems[index], newItems[index + 1]] = [newItems[index + 1], newItems[index]];
      return { ...prev, items: newItems };
    });
    setMovedWordId(movedId);
    setTimeout(() => setMovedWordId(null), 400);
  };

  const moveItem = (moving: RegisteredItem[]) => (
    <button
      onClick={() => setMovingIds(moving.map(w => w.id))}
      disabled={moving.length === 0}
      className="w-full flex items-center gap-2 px-3 py-2 text-sm text-white enabled:hover:bg-gray-700 transition-colors disabled:opacity-40"
    >
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" /></svg>
      {t('moveToFolder')}
    </button>
  );

  return (
    <div className="flex flex-col h-full text-white relative">
      <style>{`
        @keyframes accordion-open {
          0% { opacity: 0; transform: translateY(-10px); max-height: 0; }
          100% { opacity: 1; transform: translateY(0); max-height: 500px; }
        }
        .animate-accordion {
          animation: accordion-open 0.3s cubic-bezier(0.2, 0.8, 0.2, 1) forwards;
          transform-origin: top;
        }
        @keyframes modalPopup {
          0% { opacity: 0; transform: scale(0.95) translateY(10px); }
          100% { opacity: 1; transform: scale(1) translateY(0); }
        }
        @keyframes word-highlight {
          0% { background-color: rgba(29, 155, 240, 0.4); transform: scale(1.02); }
          100% { background-color: transparent; transform: scale(1); }
        }
        .animate-word-move {
          animation: word-highlight 0.4s ease-out;
        }
      `}</style>

      {/* 共通モーダル */}
      {modalData && (
        <div className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4 backdrop-blur-sm animate-in fade-in duration-300" onClick={() => setModalData(null)}>
          <div
            ref={modalRef}
            className="bg-[#16181c] border border-gray-700 rounded-xl p-5 w-full max-w-sm shadow-2xl flex flex-col max-h-full"
            onClick={e => e.stopPropagation()}
            style={{ animation: 'modalPopup 0.3s cubic-bezier(0.16, 1, 0.3, 1)', height: selected ? pickingHeight : undefined }}
          >
            <h3 className="font-bold text-lg mb-4 text-center">
              {modalData.id === '' ? t('createNewFolder') : t('editFolder')}
            </h3>

            {/* 低い画面で入りきらない時は、ここだけを動かす（「キャンセル」と「保存」は、いつも見える） */}
            <div className="flex-1 min-h-0 -mx-5 px-5 flex flex-col overflow-y-auto scrollbar-hide">
              <input
                type="text"
                value={modalData.name}
                onChange={(e) => setModalData({ ...modalData, name: e.target.value })}
                className="w-full bg-[#202327] border border-gray-600 rounded px-3 py-2 text-white mb-4 focus:border-[var(--theme-color)] outline-none"
                placeholder={t('enterFolderName')}
              />

              {/* 出来上がりの見本（2 色にすると一覧でどう見えるかを保存前に確認できる） */}
              <div
                className="relative flex-shrink-0 flex items-center justify-center h-10 rounded-2xl mb-4 shadow-md"
                style={{ background: folderFill(modalData.color) }}
              >
                <SubWave subColor={modalData.subColor} />
                <span className="relative z-[1] font-bold text-white text-sm truncate px-4" style={NAME_TEXT}>
                  {modalData.name.trim() || t('enterFolderName')}
                </span>
              </div>

              <div className="text-[10.5px] font-bold text-gray-500 mb-1.5 px-1">{t('folderColor')}</div>
              <div className="grid grid-cols-6 gap-3 mb-4 px-2">
                {FOLDER_COLORS.map(color => (
                  <button
                    key={color}
                    onClick={() => setModalData({ ...modalData, color: color })}
                    className={`w-8 h-8 rounded-full transition-all mx-auto ${modalData.color === color ? 'ring-2 ring-white scale-110' : 'opacity-60 hover:opacity-100'}`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>

              {/* サブ色（任意）。選ぶとプレートが左右 2 色になる。「なし」で単色へ戻す。 */}
              <div className="text-[10.5px] font-bold text-gray-500 mb-1.5 px-1">{t('folderSubColor')}</div>
              <div className="grid grid-cols-6 gap-3 mb-5 px-2">
                <button
                  onClick={() => setModalData({ ...modalData, subColor: undefined })}
                  title={t('folderSubColorNone')}
                  aria-label={t('folderSubColorNone')}
                  className={`w-8 h-8 rounded-full transition-all mx-auto ring-1 ring-white/25 ${!modalData.subColor ? 'ring-2 ring-white scale-110' : 'opacity-60 hover:opacity-100'}`}
                  style={{
                    background:
                      'linear-gradient(135deg,transparent 44%,rgba(255,255,255,.55) 44%,rgba(255,255,255,.55) 56%,transparent 56%),rgba(255,255,255,.10)',
                  }}
                />
                {FOLDER_COLORS.filter(c => c !== modalData.color).map(color => (
                  <button
                    key={color}
                    onClick={() => setModalData({ ...modalData, subColor: color })}
                    className={`w-8 h-8 rounded-full transition-all mx-auto ${modalData.subColor === color ? 'ring-2 ring-white scale-110' : 'opacity-60 hover:opacity-100'}`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>

              <hr className="border-gray-700 mb-4" />

              <div className="flex gap-2 mb-1">
                <input
                  type="text"
                  value={modalWordInput}
                  onChange={(e) => setModalWordInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addModalWord()}
                  placeholder={t('addWordOrTag')}
                  className="flex-1 bg-[#202327] border border-gray-600 rounded px-3 py-1.5 text-sm text-white focus:border-[var(--theme-color)] outline-none placeholder-gray-500"
                />
                <button
                  onClick={addModalWord}
                  className="bg-gray-700 text-white px-3 py-1 rounded hover:bg-gray-600 text-sm font-bold"
                >
                  ＋
                </button>
              </div>
              {/* 「一括で選択」を押すと、選んでいる間の操作に替わる */}
              <div className="flex items-center min-h-[30px] mb-2">
                {selected ? (
                  <>
                    <label className="flex items-center gap-2.5 pl-3 text-xs text-white cursor-pointer">
                      <input
                        type="checkbox" aria-label={t('selectAll')} className="accent-[var(--theme-color)] w-4 h-4"
                        checked={selected.length > 0 && selected.length === modalData.items.length}
                        ref={el => { if (el) el.indeterminate = selected.length > 0 && selected.length < modalData.items.length; }}
                        onChange={e => setPickedIds(e.target.checked ? modalData.items.map(w => w.id) : [])}
                      />
                      {t('all')}
                    </label>
                    <span role="status" className="ml-3 text-xs text-gray-400">{countText(t, 'selectedCount', selected.length)}</span>
                    <button onClick={() => setPickedIds(null)} className="ml-auto px-2 py-1 text-xs font-bold text-gray-400 hover:text-white transition-colors">
                      {t('stopSelecting')}
                    </button>
                    <KebabMenu
                      label={t('menu')} iconSize={16}
                      className="mr-3 p-1 rounded-full text-white hover:bg-gray-700 transition-colors"
                      menuClassName="bg-[#202327] border border-gray-600 rounded-lg shadow-xl py-1 min-w-[160px]"
                    >
                      {moveItem(selected)}
                      {selected.length === 0 && <p className="px-3 py-2 text-xs text-gray-400">{t('selectWordsFirst')}</p>}
                    </KebabMenu>
                  </>
                ) : (
                  <>
                    {moveTargets.length > 0 && modalData.items.length > 0 && (
                      <button onClick={startPicking} className="flex-shrink-0 mr-2 px-3 py-1 rounded-full border border-gray-600 hover:bg-gray-800 transition-colors text-xs font-bold">
                        {t('bulkSelect')}
                      </button>
                    )}
                    <p className="flex-1 text-[10px] text-gray-500 text-right break-keep">{t('maxWordsNote')}</p>
                  </>
                )}
              </div>

              <div className="flex-1 overflow-y-auto min-h-[150px] scrollbar-hide relative">
                {modalData.items.length === 0 ? (
                  <div className="text-center text-gray-500 text-xs py-10">{t('noRegisteredWordsShort')}</div>
                ) : (
                  modalData.items.map((w, index) => selected ? (
                    <label key={w.id} className="flex items-center gap-2.5 px-3 py-2.5 border-b border-[var(--border-color)] hover:bg-[var(--card-bg-color)] transition-colors cursor-pointer">
                      <input type="checkbox" checked={selected.includes(w)} onChange={() => togglePicked(w.id)} className="flex-shrink-0 accent-[var(--theme-color)] w-4 h-4" />
                      <span className="text-sm font-bold truncate">{w.text}</span>
                    </label>
                  ) : (
                    <div
                      key={w.id}
                      className={`relative flex justify-between items-center p-3 border-b border-[var(--border-color)] hover:bg-[var(--card-bg-color)] transition-colors ${movedWordId === w.id ? 'animate-word-move' : ''}`}
                    >
                      <div className="flex items-center gap-2 flex-1 min-w-0">
                        {/* 上下移動ボタン */}
                        <div className="flex flex-col gap-0.5 flex-shrink-0">
                          <button
                            onClick={() => moveModalWordUp(index)}
                            disabled={index === 0}
                            className={`p-0.5 rounded hover:bg-gray-700 transition-colors ${index === 0 ? 'opacity-30 cursor-not-allowed' : 'text-gray-400 hover:text-white'}`}
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M18 15l-6-6-6 6" />
                            </svg>
                          </button>
                          <button
                            onClick={() => moveModalWordDown(index)}
                            disabled={index === modalData.items.length - 1}
                            className={`p-0.5 rounded hover:bg-gray-700 transition-colors ${index === modalData.items.length - 1 ? 'opacity-30 cursor-not-allowed' : 'text-gray-400 hover:text-white'}`}
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M6 9l6 6 6-6" />
                            </svg>
                          </button>
                        </div>
                        {editingWordId === w.id ? (
                          <div className="flex items-center gap-1 flex-1 min-w-0">
                            <input
                              type="text"
                              value={editingWordText}
                              onChange={(e) => setEditingWordText(e.target.value)}
                              onKeyDown={(e) => { if (e.key === 'Enter') confirmEditModalWord(); if (e.key === 'Escape') cancelEditModalWord(); }}
                              autoFocus
                              className="flex-1 min-w-0 bg-[#202327] border border-[var(--theme-color)] rounded px-2 py-1 text-sm text-white outline-none"
                            />
                            <button onClick={confirmEditModalWord} className="text-green-400 hover:text-green-300 p-1 flex-shrink-0">
                              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6L9 17l-5-5" /></svg>
                            </button>
                            <button onClick={cancelEditModalWord} className="text-gray-500 hover:text-gray-300 p-1 flex-shrink-0">
                              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
                            </button>
                          </div>
                        ) : (
                          <span className="text-sm font-bold truncate">{w.text}</span>
                        )}
                      </div>

                      {editingWordId !== w.id && (
                        <KebabMenu
                          label={t('menu')} iconSize={16}
                          className="text-gray-500 hover:text-white p-1 flex-shrink-0"
                          menuClassName="bg-[#202327] border border-gray-600 rounded-lg shadow-xl py-1 min-w-[160px]"
                        >
                          <button
                            onClick={() => startEditModalWord(w)}
                            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-white hover:bg-gray-700 transition-colors"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z" /></svg>
                            {t('editWord')}
                          </button>
                          {moveTargets.length > 0 && moveItem([w])}
                          <button
                            onClick={() => removeModalWord(w.id)}
                            className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-400 hover:bg-gray-700 transition-colors"
                          >
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></svg>
                            {t('delete')}
                          </button>
                        </KebabMenu>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex gap-3 mt-4">
              <button onClick={() => setModalData(null)} className="flex-1 py-2 rounded-full border border-gray-600 hover:bg-gray-800 transition-colors text-sm font-bold">{t('cancel')}</button>
              <button onClick={addFolder} className="flex-1 py-2 rounded-full bg-[var(--theme-color)] text-white font-bold hover:opacity-90 transition-opacity text-sm">{t('save')}</button>
            </div>
          </div>
        </div>
      )}

      {movingWords.length > 0 && modalData && (
        <MoveDialog t={t} words={movingWords} from={modalData} targets={moveTargets} onMove={moveToFolder} onClose={() => setMovingIds([])} />
      )}

      <div className="flex border-b border-[var(--border-color)]">
        <button
          onClick={() => setActiveTab('words')}
          className={`flex-1 py-3 text-sm font-bold transition-colors ${activeTab === 'words' ? 'text-[var(--theme-color)] border-b-2 border-[var(--theme-color)]' : 'text-gray-500 hover:bg-[var(--card-bg-color)]'}`}
        >
          {t('words')}
        </button>
        <button
          onClick={() => setActiveTab('folders')}
          className={`flex-1 py-3 text-sm font-bold transition-colors ${activeTab === 'folders' ? 'text-[var(--theme-color)] border-b-2 border-[var(--theme-color)]' : 'text-gray-500 hover:bg-[var(--card-bg-color)]'}`}
        >
          {t('folders')}
        </button>
      </div>

      <div className="flex-1 flex flex-col min-h-0">
        {activeTab === 'words' && (
          <div className="flex flex-col h-full animate-in fade-in duration-300">
            <div className="p-4 border-b border-[var(--border-color)]">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={wordInput}
                  onChange={(e) => setWordInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && addWord()}
                  placeholder={t('enterWordOrTag')}
                  className="flex-1 bg-[var(--card-bg-color)] border border-transparent focus:border-[var(--theme-color)] rounded-full px-4 py-2 text-white placeholder-gray-500 outline-none transition-all"
                />
                <button
                  onClick={addWord}
                  className="bg-[var(--theme-color)] text-white px-5 py-2 rounded-full font-bold hover:opacity-90 transition-opacity text-sm whitespace-nowrap"
                >
                  {t('add')}
                </button>
              </div>
            </div>

            <div ref={listRef} className="flex-1 overflow-y-auto scrollbar-hide pb-20">
              {words.length === 0 ? (
                <div className="text-center text-gray-500 py-10 text-sm">{t('noRegisteredWords')}</div>
              ) : (
                words.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => onSearch(item.text)}
                    className="flex justify-between items-center p-4 border-b border-[var(--border-color)] hover:bg-[var(--card-bg-color)] cursor-pointer transition-colors"
                  >
                    <div className="flex items-center gap-3">

                      {/* 固定ピンアイコン */}
                      {item.isPinned && (
                        <div className="text-white transform rotate-45 flex-shrink-0">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M16 9V4h1c.55 0 1-.45 1-1s-.45-1-1-1H7c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3z" />
                          </svg>
                        </div>
                      )}
                      <span className="font-bold text-[1em]">{item.text}</span>
                    </div>

                    <KebabMenu
                      label={t('menu')} iconSize={20}
                      className="text-gray-500 hover:text-white p-2 rounded-full hover:bg-black/20 transition-colors"
                      menuClassName="w-28 bg-[#16181c] border border-gray-700 rounded-lg shadow-2xl"
                    >
                      <button
                        onClick={() => toggleWordPin(item.id)}
                        className="w-full text-center px-4 py-2 text-sm text-white hover:bg-[#2f3336] transition-colors font-bold border-b border-gray-800"
                      >
                        {item.isPinned ? t('unpin') : t('pin')}
                      </button>
                      <button
                        onClick={() => removeWord(item.id)}
                        className="w-full text-center px-4 py-2 text-sm text-red-400 hover:bg-[#2f3336] transition-colors font-bold"
                      >
                        {t('delete')}
                      </button>
                    </KebabMenu>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {activeTab === 'folders' && (
          <div className="flex flex-col h-full animate-in fade-in duration-300">
            <div className="p-4 border-b border-[var(--border-color)]">
              <button
                onClick={handleOpenCreateModal}
                className="w-full py-3 rounded-full border border-[var(--border-color)] hover:bg-[var(--card-bg-color)] text-[var(--theme-color)] font-bold transition-all flex items-center justify-center gap-2 shadow-sm"
              >
                <span>＋</span> {t('createNewFolderButton')}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto scrollbar-hide p-4 space-y-3 pb-32">
              {folders.length === 0 ? (
                <div className="text-center text-gray-500 py-10 text-sm">{t('youCanCreateFolders')}</div>
              ) : (
                folders.map((folder, index) => (
                  <div
                    key={folder.id}
                    className={`
                      relative rounded-2xl shadow-md transition-all
                      ${draggedItemIndex === index ? 'opacity-50' : 'opacity-100'}
                    `}
                    onDragOver={handleDragOver}
                    onDragEnter={() => handleDragEnter(index)}
                  >
                    <div
                      draggable={false}
                      onClick={() => toggleFolder(folder.id)}
                      style={{ background: folderFill(folder.color) }}
                      className={`
                        flex justify-between items-center px-4 py-3 cursor-default select-none relative z-10 transition-all duration-300
                        ${selectedFolderId === folder.id ? 'rounded-t-2xl' : 'rounded-2xl'}
                      `}
                    >
                      <SubWave subColor={folder.subColor} />
                      {/* グリップアイコン: 固定時は opacity-0 & cursor-default で表示なし・禁止マークなし */}
                      <div
                        className={`absolute left-3 top-1/2 transform -translate-y-1/2 p-2 z-20 ${folder.isPinned ? 'opacity-0 cursor-default' : 'cursor-move text-white/50 hover:text-white'}`}
                        draggable={!folder.isPinned}
                        onDragStart={(e) => handleDragStart(e, index)}
                        onDragEnd={handleDragEnd}
                        title={folder.isPinned ? "" : t('dragToMove')}
                        onClick={(e) => e.stopPropagation()}
                      >
                        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>
                      </div>

                      <span
                        className="relative z-[1] font-bold text-white text-[1.1em] truncate w-full text-center pointer-events-none px-10"
                        style={NAME_TEXT}
                      >
                        {folder.name}
                      </span>

                      <div className="absolute right-2 top-1/2 transform -translate-y-1/2 z-30 flex items-center">
                        {folder.isPinned && (
                          <div className="mr-2 text-white drop-shadow-md animate-in fade-in zoom-in transform rotate-45">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                              <path d="M16 9V4h1c.55 0 1-.45 1-1s-.45-1-1-1H7c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3z" />
                            </svg>
                          </div>
                        )}

                        <KebabMenu
                          label={t('menu')} iconSize={20}
                          className="text-white/80 hover:text-white p-2 rounded-full hover:bg-black/20 transition-colors"
                          menuClassName="w-28 bg-[#16181c] border border-gray-700 rounded-lg shadow-2xl"
                        >
                          <button
                            onClick={() => handleOpenEditModal(folder)}
                            className="w-full text-center px-4 py-3 text-sm text-white hover:bg-[#2f3336] transition-colors font-bold border-b border-gray-800"
                          >
                            {t('edit')}
                          </button>
                          <button
                            onClick={() => togglePin(folder.id)}
                            className="w-full text-center px-4 py-3 text-sm text-white hover:bg-[#2f3336] transition-colors font-bold border-b border-gray-800"
                          >
                            {folder.isPinned ? t('unpin') : t('pin')}
                          </button>
                          <button
                            onClick={() => removeFolder(folder.id)}
                            className="w-full text-center px-4 py-3 text-sm text-red-400 hover:bg-[#2f3336] transition-colors font-bold"
                          >
                            {t('delete')}
                          </button>
                        </KebabMenu>
                      </div>
                    </div>

                    <div
                      className={`
                        grid transition-[grid-template-rows,opacity] duration-300 ease-in-out
                        ${selectedFolderId === folder.id ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}
                      `}
                    >
                      <div className="overflow-hidden">
                        <div className="bg-[#16181c] border-t border-gray-700 rounded-b-2xl">
                          {folder.items.length === 0 ? (
                            <div className="p-4 text-center text-gray-500 text-xs">{t('noRegisteredWordsShort')}</div>
                          ) : (
                            <div className={folder.items.length > 10 ? 'max-h-[440px] overflow-y-auto scrollbar-hide' : ''}>
                              {folder.items.map(item => (
                                <div
                                  key={item.id}
                                  onClick={() => onSearch(item.text)}
                                  className="flex items-center px-4 py-3 border-b border-gray-800 last:border-0 hover:bg-[#1d1f23] cursor-pointer transition-colors"
                                >
                                  <div className="w-6 flex justify-center flex-shrink-0">
                                    <div className="w-1.5 h-1.5 rounded-full bg-gray-500"></div>
                                  </div>
                                  <span className="text-white text-sm font-bold">{item.text}</span>
                                </div>
                              ))}
                              {folder.items.length > 10 && (
                                <div className="sticky bottom-0 bg-gradient-to-t from-[#16181c] to-transparent h-6 pointer-events-none" />
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

      </div>
    </div>
  );
};