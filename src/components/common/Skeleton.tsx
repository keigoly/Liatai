// src/components/common/Skeleton.tsx
// 読み込み中の表示。実物と同じ大きさの灰色の枠を、ゆっくり点滅させる（周期 2 秒）。
// 「視差効果を減らす」設定では点滅を止め、読み上げには「読み込み中」だけを伝える。

import type { ReactNode } from 'react';

const Bar = ({ className }: { className: string }) => (
  <div className={`bg-[var(--border-color)] rounded ${className}`} />
);

const Skeleton = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <p role="status" className="sr-only">{label}</p>
    <div aria-hidden="true" className="animate-pulse motion-reduce:animate-none">{children}</div>
  </div>
);

const rows = (count: number) => Array.from({ length: count }, (_, i) => i);

/** 投稿の一覧（TweetCard と同じ寸法）。 */
export const PostListSkeleton = ({ label, count = 8 }: { label: string; count?: number }) => (
  <Skeleton label={label}>
    {rows(count).map((i) => (
      <div key={i} className="p-4 flex gap-3 border-b border-[var(--border-color)]">
        <Bar className="w-10 h-10 !rounded-full flex-shrink-0" />
        <div className="flex-1 min-w-0">
          <Bar className="h-[1em] w-1/2 mb-2.5" />
          <Bar className="h-[1em] w-full mb-2" />
          <Bar className={`h-[1em] ${i % 2 ? 'w-3/4' : 'w-2/5'}`} />
          <Bar className="h-[1em] w-full mt-3" />
        </div>
      </div>
    ))}
  </Skeleton>
);

/** トレンドの一覧（TrendList と同じ寸法）。 */
export const TrendListSkeleton = ({ label, count = 12 }: { label: string; count?: number }) => (
  <Skeleton label={label}>
    <div className="pt-2">
      {rows(count).map((i) => (
        <div key={i} className="flex p-3 border-b border-[var(--border-color)]">
          <div className="w-10 mr-3 pt-1 flex flex-col items-center">
            <Bar className="h-[1.3em] w-5 mb-2" />
            <Bar className="h-[1em] w-3" />
          </div>
          <Bar className={`h-[1.2em] ${i % 2 ? 'w-1/2' : 'w-1/3'}`} />
        </div>
      ))}
    </div>
  </Skeleton>
);
