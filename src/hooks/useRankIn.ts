// src/hooks/useRankIn.ts
// トレンドの行を、見える所に入ったものから、上から順に現れさせる

import { useLayoutEffect, useRef, type RefObject } from 'react';

/** 次の行が動き始めるまでの間隔 */
const STEP_MS = 100;

/** App.tsx の .animate-rank-in は、この値が付くまで透明なまま待つ。 */
const DELAY = '--rank-delay';

/**
 * 開いた時に全部の行を順に動かすと、50 位が出るのは 5 秒後になり、それまで下の方が空白に見える。
 * そのため、見えていない行は待たせておき、下へ動かして入ってきた時に動かす。
 * 返す ref は、行（.animate-rank-in）を並べる要素に付ける。
 */
export function useRankIn(rowCount: number, updateTime: string, scrollRef: RefObject<HTMLElement | null>) {
  const listRef = useRef<HTMLDivElement>(null);
  const flow = useRef({ updateTime: '', startedAt: 0 }); // いま流れている分

  useLayoutEffect(() => {
    if (!listRef.current) return;
    const rows = [...listRef.current.querySelectorAll<HTMLElement>('.animate-rank-in')];
    const isAtTop = () => (scrollRef.current?.scrollTop ?? 0) < rows[0].offsetHeight;

    // 更新された時は、もう一度上から現れさせる。下の方を読んでいる途中なら、見えている行を消さない。
    // 窓が隠れている間も消さない（戻ってきた時に、一覧が空から始まる）
    if (flow.current.updateTime !== updateTime) {
      flow.current = { updateTime, startedAt: performance.now() };
      if (isAtTop() && !document.hidden) rows.forEach((row) => row.style.removeProperty(DELAY));
    }

    const observer = new IntersectionObserver((entries) => {
      const entered = entries.filter((entry) => entry.isIntersecting).map((entry) => rows.indexOf(entry.target as HTMLElement));
      // 後から届いた分（21 位から下）が最初から見えている時は、上から続いている流れの後につなぐ
      const flowing = isAtTop() ? (performance.now() - flow.current.startedAt) / STEP_MS : Infinity;
      const from = Math.min(entered[0], flowing);
      for (const i of entered) {
        observer.unobserve(rows[i]);
        rows[i].style.setProperty(DELAY, `${(i - from) * STEP_MS}ms`);
      }
    });
    rows.filter((row) => !row.style.getPropertyValue(DELAY)).forEach((row) => observer.observe(row));
    return () => observer.disconnect();
  }, [rowCount, updateTime, scrollRef]);

  return listRef;
}
