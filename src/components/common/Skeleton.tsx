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

/** 文字 1 行ぶん。行の高さの中に、少し細い枠を置く */
const Line = ({ row, bar }: { row: string; bar: string }) => (
  <div className={`flex items-center ${row}`}><Bar className={bar} /></div>
);

const rows = (count: number) => Array.from({ length: count }, (_, i) => i);

/** 投稿の一覧（TweetCard と同じ寸法）。 */
export const PostListSkeleton = ({ label }: { label: string }) => (
  <Skeleton label={label}>
    {rows(8).map((i) => (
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

/** 人気ポストの一覧。名前とアイコンは無く、どれにも画像が付く。 */
export const PopularListSkeleton = ({ label }: { label: string }) => (
  <Skeleton label={label}>
    {rows(4).map((i) => (
      <div key={i} className="p-4 border-b border-[var(--border-color)]">
        <Bar className="h-[1em] w-full mb-2" />
        <Bar className={`h-[1em] ${i % 2 ? 'w-3/4' : 'w-2/5'}`} />
        <Bar className="h-40 w-3/5 !rounded-lg mt-3" />
        <Bar className="h-[1em] w-full mt-3" />
      </div>
    ))}
  </Skeleton>
);

/** 電車の遅延（RailDelayList と同じ寸法）。 */
export const RailDelaySkeleton = ({ label }: { label: string }) => (
  <Skeleton label={label}>
    {rows(4).map((i) => (
      <div key={i}>
        <Line row="h-9 px-4 pt-2 border-b border-[var(--border-color)]" bar="h-3 w-10" />
        {rows(2).map((n) => (
          <Line key={n} row="h-[3.2em] px-4 border-b border-[var(--border-color)]" bar={`h-[1em] ${(i + n) % 2 ? 'w-1/2' : 'w-1/3'}`} />
        ))}
      </div>
    ))}
  </Skeleton>
);

/** トレンドの一覧（TrendList と同じ寸法）。 */
export const TrendListSkeleton = ({ label }: { label: string }) => (
  <Skeleton label={label}>
    <div className="pt-2">
      {rows(12).map((i) => (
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

/** ポスト数グラフ（TweetGraph の中身と同じ寸法）。 */
export const GraphSkeleton = ({ label }: { label: string }) => (
  <Skeleton label={label}>
    <Line row="h-7 mb-1" bar="h-5 w-28" />
    <Line row="h-4 mb-1" bar="h-3 w-20" />
    <Bar className="w-full aspect-[320/124]" />
    <Line row="h-[15px]" bar="h-2 w-52" />
    <Line row="h-4 mt-2 mb-1" bar="h-3 w-16" />
    <Line row="mt-2 justify-center" bar="w-12 h-12 !rounded-full" />
  </Skeleton>
);
