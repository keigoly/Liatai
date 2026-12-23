// src/components/panes/PaneBoard.tsx
// 同じ画面を横に並べる場所。どの幅で並べるか、右の空いた場所に何を出すかは usePaneLayout が決める

import { useEffect, useRef, type RefObject } from 'react';
import { PANES } from '../../constants/index';
import { usePaneLayout } from '../../hooks/usePaneLayout';
import type { PanesState } from '../../hooks/usePanes';
import { AddPane } from './AddPane';
import { Pane, type PaneHandle, type SharedState } from './Pane';

interface PaneBoardProps {
  shared: SharedState;
  board: PanesState;
  /** 開いている投稿のメニュー（「画面の ID:投稿の ID」）。全画面で 1 つだけ開く。 */
  openMenu: string | null;
  setOpenMenu: (menu: string | null) => void;
  leftPaneRef: RefObject<PaneHandle | null>;
}

export const PaneBoard = ({ shared, board, openMenu, setOpenMenu, leftPaneRef }: PaneBoardProps) => {
  const { t, isEmbedded } = shared;
  const { panes, count, activeCount } = board;
  const { boardRef, gapRef } = usePaneLayout({ count, onSettle: board.fit, isEmbedded });

  // 数が増えるのは「＋」を押した時だけ。ボタンは消えるか動くので、キーボードの操作は、出した画面から続けられるようにする
  const previousCount = useRef(count);
  useEffect(() => {
    if (count > previousCount.current) {
      boardRef.current?.querySelector<HTMLElement>(`:scope > :nth-child(${count}) > [tabindex]`)?.focus({ preventScroll: true });
    }
    previousCount.current = count;
  }, [count, boardRef]);

  return (
    <div className="relative flex-1 min-w-0 h-full">
      <main ref={boardRef} className={`h-full overflow-clip ${isEmbedded ? 'flex' : 'grid grid-flow-col auto-cols-[100%] grid-rows-[100%]'}`}>
        {panes.map((pane, index) => (
          <Pane
            key={pane.id}
            ref={index === 0 ? leftPaneRef : undefined}
            shared={shared}
            pane={pane}
            label={t('paneLabel').replace('{n}', String(index + 1))}
            isVisible={index < count}
            isActive={index < activeCount}
            paneCount={count}
            loadDelayMs={index * PANES.INITIAL_STAGGER_MS}
            openMenuId={openMenu?.startsWith(`${pane.id}:`) ? openMenu.slice(pane.id.length + 1) : null}
            onMenuToggle={(postId) => setOpenMenu(postId && `${pane.id}:${postId}`)}
            onChange={(patch) => board.update(pane.id, patch)}
            onClose={count > 1 ? () => board.remove(pane.id) : undefined}
          />
        ))}
        {isEmbedded && <div className="flex-1 bg-[var(--bg-color)] hidden sm:block transition-colors duration-300"></div>}
      </main>
      {!isEmbedded && <AddPane ref={gapRef} t={t} onAdd={board.add} />}
    </div>
  );
};
