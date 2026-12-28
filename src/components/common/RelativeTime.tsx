// src/components/common/RelativeTime.tsx
// 相対時間表示コンポーネント（既存ファイルを移動）

import { useState, useEffect } from 'react';
import type { TranslationKey } from '../../i18n/translations';

interface Props {
    t: (key: TranslationKey) => string;
    initialText: string;
    createdAt: number;
}

/** 「3分前」や「昨日 20:57」の中の、表示の言語に合わせる言葉。長い方から探す */
const WORDS: Record<string, TranslationKey> = { 秒前: 'secondsAgo', 分前: 'minutesAgo', 時間前: 'hoursAgo', 日前: 'daysAgo', 秒: 'seconds', 分: 'minutes', 昨日: 'postedYesterday' };

export const RelativeTime = ({ t, initialText, createdAt }: Props) => {
    const [displayTime, setDisplayTime] = useState(initialText);

    useEffect(() => {
        // そもそも「秒」「分」が含まれていない（絶対時刻など）場合は更新しない
        if (!initialText.match(/秒|分/)) return;

        // 1秒ごとに時間を再計算して表示を更新する関数
        const updateTime = () => {
            const now = Date.now();
            const diffMs = now - createdAt; // 経過時間(ミリ秒)
            const diffSec = Math.floor(diffMs / 1000);

            // 時間のフォーマット処理
            if (diffSec < 60) {
                // 60秒未満なら「〇秒」
                setDisplayTime(`${Math.max(1, diffSec)}秒`);
            } else if (diffSec < 3600) {
                // 1時間未満なら「〇分」
                setDisplayTime(`${Math.floor(diffSec / 60)}分`);
            } else {
                // 開いたまま 1 時間を過ぎた時（元の表示に戻すと、「3分前」のような古い時間になる）
                setDisplayTime(`${Math.floor(diffSec / 3600)}時間前`);
            }
        };

        // 初回実行
        updateTime();

        // 5秒ごとに更新（秒単位の変化を見せるため）
        const intervalId = setInterval(updateTime, 5000);

        return () => clearInterval(intervalId);
    }, [initialText, createdAt]);

    return <span>{displayTime.replace(/(?:秒|分|時間|日)前|秒|分|昨日/, (word) => t(WORDS[word]))}</span>;
};
