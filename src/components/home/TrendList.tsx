// src/components/home/TrendList.tsx
// トレンド一覧表示コンポーネント

import type { RefObject } from 'react';
import type { TranslationKey } from '../../i18n/translations';
import type { TrendItem } from '../../types/index';
import { RANK_COLORS } from '../../constants/index';
import { useRankIn } from '../../hooks/useRankIn';
import { LoadFailed } from '../common/Notice';
import { TrendListSkeleton } from '../common/Skeleton';

interface TrendListProps {
    t: (key: TranslationKey) => string;
    trends: TrendItem[];
    updateTime: string;
    isLoading: boolean;
    onTrendClick: (keyword: string) => void;
    onRetry: () => void;
    onBackToTop: () => void;
    /** この一覧を動かしている入れ物。 */
    scrollRef: RefObject<HTMLElement | null>;
}

const getRankColor = (rank: number): string => {
    if (rank === 1) return RANK_COLORS[1];
    if (rank === 2) return RANK_COLORS[2];
    if (rank === 3) return RANK_COLORS[3];
    return RANK_COLORS.default;
};

const TrendStatus = ({ state }: { state: string }) => {
    switch (state) {
        case 'up':
            return (
                <div className="flex justify-center pt-1">
                    <svg
                        width="1em"
                        height="1em"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="#ef4444"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        <path d="M12 19V5M5 12l7-7 7 7" />
                    </svg>
                </div>
            );
        case 'down':
            return (
                <div className="flex justify-center pt-1">
                    <svg
                        width="1em"
                        height="1em"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="#22c55e"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    >
                        <path d="M12 5v14M5 12l7 7 7-7" />
                    </svg>
                </div>
            );
        case 'new':
            return (
                <span className="text-[0.6em] font-bold text-orange-400 border border-orange-400 px-1 rounded">
                    NEW
                </span>
            );
        default:
            return <span className="text-gray-600 text-[1.2em] leading-none">-</span>;
    }
};

export const TrendList = ({ t, trends, updateTime, isLoading, onTrendClick, onRetry, onBackToTop, scrollRef }: TrendListProps) => {
    const listRef = useRankIn(trends.length, updateTime, scrollRef);

    // 更新のたびに一覧を消さないよう、枠を出すのはまだ 1 件も無い時だけにする
    if (trends.length === 0) {
        return isLoading ? (
            <TrendListSkeleton label={t('loading')} />
        ) : (
            <LoadFailed t={t} message="trendsFailed" onRetry={onRetry} />
        );
    }

    return (
        <div ref={listRef} className="pt-2">
            {trends.map((item) => (
                <div
                    key={item.rank}
                    onClick={() => onTrendClick(item.keyword)}
                    className="flex p-3 border-b border-[var(--border-color)] hover:bg-[var(--card-bg-color)] cursor-pointer transition-colors animate-rank-in"
                >
                    {/* ランク */}
                    <div className="flex flex-col items-center w-10 mr-3 pt-1">
                        <span className={`text-[1.3em] font-bold leading-none mb-1 ${getRankColor(item.rank)}`}>
                            {item.rank}
                        </span>
                        <TrendStatus state={item.state} />
                    </div>

                    {/* キーワード・説明 */}
                    <div className="flex-1 min-w-0">
                        <div className="font-bold text-[1em] text-white leading-snug mb-1">
                            {item.keyword}
                        </div>
                        {item.description && (
                            <p className="text-[0.8em] text-gray-400 line-clamp-2 leading-relaxed mb-1">
                                {item.description}
                            </p>
                        )}
                    </div>

                    {/* 画像 */}
                    {item.imageUrl && (
                        <div className="ml-3 w-16 h-16 flex-shrink-0">
                            <img
                                src={item.imageUrl}
                                alt="Trend"
                                className="w-full h-full object-cover rounded-lg border border-gray-700"
                            />
                        </div>
                    )}
                </div>
            ))}

            {/* 一覧の終わり。余白を空けずに、幅いっぱいのボタンにする */}
            <button
                type="button"
                onClick={onBackToTop}
                className="w-full h-10 flex items-center justify-center gap-1.5 text-[0.9em] font-bold text-[var(--theme-color)] hover:bg-[var(--card-bg-color)] transition-colors"
            >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
                <span>{t('trendsToTop')}</span>
            </button>
        </div>
    );
};
