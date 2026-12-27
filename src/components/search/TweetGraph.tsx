// src/components/search/TweetGraph.tsx
// ポスト数グラフ（開閉式パネル）

import { useState, useEffect, useCallback, useRef } from 'react';
import { GRAPH_PERIOD_OPTIONS } from '../../constants/index';
import { fetchTransitionGraph } from '../../services/realtimeService';
import type { Language, TranslationKey } from '../../i18n/translations';
import type { TransitionResult, GraphPeriod, PostPeriod } from '../../types/index';
import { formatPeriod } from '../../utils/period';
import { LoadFailed } from '../common/Notice';
import { GraphSkeleton } from '../common/Skeleton';

interface TweetGraphProps {
  t: (key: TranslationKey) => string;
  language: Language;
  keyword: string;
  defaultPeriod?: GraphPeriod;
  refreshTrigger?: number;
  /** いま見ている、過去のポストの期間。グラフの上に示す。 */
  shown?: PostPeriod;
  /** グラフの点を押して、その時間帯のポストを見る。渡さない時は、押せない。 */
  onPick?: (period: PostPeriod) => void;
}

/** 1 つの期間のグラフ。取れるまでは、取っている途中か、取れなかったか */
type GraphState = TransitionResult | 'loading' | 'failed';
const isLoaded = (graph?: GraphState): graph is TransitionResult => typeof graph === 'object';

// 時間フォーマット
const formatTime = (ts: number, period: GraphPeriod): string => {
  const d = new Date(ts * 1000);
  if (period === '7d' || period === '30d') {
    return `${d.getMonth() + 1}/${d.getDate()}`;
  }
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// SVG折れ線グラフ
const LineChart = ({ t, data, period, language, shown, onPick }: { data: TransitionResult; period: GraphPeriod } & Pick<TweetGraphProps, 't' | 'language' | 'shown' | 'onPick'>) => {
  const entries = data.entries;
  if (entries.length === 0) return null;

  const W = 320;
  const H = 124;
  // 上の余白には、いちばん高い点の件数と時刻が入る
  const PAD = { top: 24, right: 10, bottom: 28, left: 5 };
  const chartW = W - PAD.left - PAD.right;
  const chartH = H - PAD.top - PAD.bottom;

  const maxCount = Math.max(...entries.map(e => e.count), 1);
  const divisor = Math.max(entries.length - 1, 1);
  const points = entries.map((e, i) => ({
    x: PAD.left + (i / divisor) * chartW,
    y: PAD.top + chartH - (e.count / maxCount) * chartH,
    count: e.count,
    from: e.from,
  }));

  const linePath = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
  const areaPath = `${linePath} L${points[points.length - 1].x},${PAD.top + chartH} L${points[0].x},${PAD.top + chartH} Z`;

  // ピーク地点
  const peak = points.reduce((max, p) => p.count > max.count ? p : max, points[0]);

  // 左右の端の文字は、枠からはみ出すと欠けるので、収まる所まで内側へ寄せる（half は文字の幅の半分。時刻は 21、件数は数字 1 つ 5.5 と「件」8 で見積もる）
  const inside = (x: number, half: number) => Math.min(Math.max(x, half), W - half);
  const timeHalf = 10.5;
  const peakX = inside(peak.x, Math.max(timeHalf, (String(peak.count).length * 5.5 + 8) / 2));

  // X軸ラベル（5つ程度）
  const labelStep = Math.max(1, Math.floor(entries.length / 5));
  const xLabels = entries.filter((_, i) => i % labelStep === 0 || i === entries.length - 1);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full">
      {/* グリッド線 */}
      {[0, 0.25, 0.5, 0.75, 1].map(r => (
        <line key={r} x1={PAD.left} y1={PAD.top + chartH * (1 - r)} x2={W - PAD.right} y2={PAD.top + chartH * (1 - r)}
          stroke="var(--border-color)" strokeWidth="0.5" opacity="0.3" />
      ))}

      {/* 塗りつぶし */}
      <path d={areaPath} fill="var(--theme-color)" opacity="0.1" />
      {/* ライン */}
      <path d={linePath} fill="none" stroke="var(--theme-color)" strokeWidth="1.5" />

      {/* ピーク表示 */}
      {peak.count > 0 && (
        <>
          <circle cx={peak.x} cy={peak.y} r="3" fill="var(--theme-color)" />
          <text x={peakX} y={peak.y - 8} textAnchor="middle" fontSize="8" fill="#e7e9ea" fontWeight="bold">
            {peak.count}{t('items')}
          </text>
          <text x={peakX} y={peak.y - 16} textAnchor="middle" fontSize="7" fill="#8b98a5">
            {formatTime(peak.from, period)}
          </text>
        </>
      )}

      {/* X軸ラベル */}
      {xLabels.map((e, i) => {
        const idx = entries.indexOf(e);
        const x = inside(PAD.left + (idx / divisor) * chartW, timeHalf);
        return (
          <text key={i} x={x} y={H - 4} textAnchor="middle" fontSize="7" fill="#8b98a5">
            {formatTime(e.from, period)}
          </text>
        );
      })}

      {/* 点ごとの、押せる範囲。0 件の所は押せない（右端には、まだ来ていない時間帯も並ぶ） */}
      {onPick && entries.map(({ from, to, count }, i) => {
        const range = { since: from, until: to - 1 };
        const isShown = shown !== undefined && shown.since <= range.until && range.since <= shown.until;
        return (
          <rect key={from} x={points[i].x - chartW / divisor / 2} y={0} width={chartW / divisor} height={PAD.top + chartH}
            className={`${count > 0 ? 'cursor-pointer' : 'pointer-events-none'} ${isShown ? 'fill-white/20' : 'fill-transparent hover:fill-white/10'}`} onClick={() => onPick(range)}>
            <title>{t('graphPoint').replace('{period}', formatPeriod(range, language)).replace('{n}', String(count))}</title>
          </rect>
        );
      })}
    </svg>
  );
};

// 感情円グラフ
const SentimentChart = ({ t, positive, negative }: { positive: number; negative: number } & Pick<TweetGraphProps, 't'>) => {
  if (positive === 0 && negative === 0) return null;
  const total = positive + negative;
  const posRatio = total > 0 ? positive / total : 0;
  const angle = posRatio * 360;

  const r = 22;
  const cx = 26;
  const cy = 26;
  const rad = (angle - 90) * (Math.PI / 180);
  const largeArc = angle > 180 ? 1 : 0;
  const endX = cx + r * Math.cos(rad);
  const endY = cy + r * Math.sin(rad);

  const posPath = angle >= 360
    ? `M${cx},${cy - r} A${r},${r} 0 1,1 ${cx - 0.01},${cy - r} Z`
    : `M${cx},${cy} L${cx},${cy - r} A${r},${r} 0 ${largeArc},1 ${endX},${endY} Z`;

  return (
    <div className="flex items-center justify-center gap-3 mt-2">
      <span className="text-green-400 font-bold text-sm">{Math.round(posRatio * 100)}%</span>
      <span className="text-xs text-[#e7e9ea]">{t('positive')}</span>
      <svg viewBox="0 0 52 52" className="w-12 h-12">
        <circle cx={cx} cy={cy} r={r} fill="#e24949" />
        {posRatio > 0 && <path d={posPath} fill="#4caf50" />}
      </svg>
      <span className="text-xs text-[#e7e9ea]">{t('negative')}</span>
      <span className="text-red-400 font-bold text-sm">{Math.round((1 - posRatio) * 100)}%</span>
    </div>
  );
};

/** 検索した語のポスト数。語か、デフォルト期間が変わる時は、key を変えて作り直す（前の語の結果が、遅れて届いて混ざらないように）。 */
export const TweetGraph = ({ t, language, keyword, defaultPeriod = '6h', refreshTrigger = 0, shown, onPick }: TweetGraphProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const [period, setPeriod] = useState<GraphPeriod>(defaultPeriod);
  const [graphs, setGraphs] = useState<Partial<Record<GraphPeriod, GraphState>>>({});

  const graph = graphs[period];
  const summary = graphs[defaultPeriod];

  const loadGraph = useCallback(async (p: GraphPeriod) => {
    if (!keyword) return;
    // 取れている分は、取り直している間も、取り直せなかった時も残す
    const put = (next: GraphState) => setGraphs(prev => (isLoaded(prev[p]) && !isLoaded(next) ? prev : { ...prev, [p]: next }));
    put('loading');
    put(await fetchTransitionGraph(keyword, p) ?? 'failed');
  }, [keyword]);

  // デフォルト期間を自動取得（件数表示用）
  useEffect(() => {
    void loadGraph(defaultPeriod);
  }, [defaultPeriod, loadGraph]);

  // ベストポスト更新時にグラフも再取得
  const lastRefreshTrigger = useRef(refreshTrigger);
  useEffect(() => {
    if (refreshTrigger > lastRefreshTrigger.current && keyword) {
      lastRefreshTrigger.current = refreshTrigger;
      void loadGraph(defaultPeriod);
      // グラフが開いていて別の期間を表示中ならそちらも更新
      if (isOpen && period !== defaultPeriod) void loadGraph(period);
    }
  }, [refreshTrigger, keyword, defaultPeriod, isOpen, period, loadGraph]);

  // 開いた時と、期間を選んだ時。まだ無ければ取りに行く（前に取れなかった時も、もう一度）
  const showPeriod = (p: GraphPeriod) => {
    setPeriod(p);
    if (!graphs[p] || graphs[p] === 'failed') void loadGraph(p);
  };

  return (
    <div className="border-b border-[var(--border-color)]">
      {/* 開閉ボタン */}
      <button
        onClick={() => {
          if (!isOpen) showPeriod(period);
          setIsOpen(!isOpen);
        }}
        className="w-full flex items-center justify-between px-4 py-2 text-xs text-[#8b98a5] hover:bg-[var(--card-bg-color)] transition-colors"
      >
        <span className="flex items-center gap-1.5">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="22,12 18,12 15,21 9,3 6,12 2,12" />
          </svg>
          {t('graph')}
          {!isOpen && isLoaded(summary) && <span className="text-[var(--theme-color)] font-bold ml-1">{summary.totalCount}{t('items')}</span>}
          {!isOpen && summary === 'failed' && <span className="ml-1">{t('graphFailed')}</span>}
        </span>
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
          className={`transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`}>
          <polyline points="6,9 12,15 18,9" />
        </svg>
      </button>

      {/* パネル内容（アニメーション付き開閉）。閉じている間は、中の案内やボタンを読み上げにもキー操作にも出さない */}
      <div
        className={`grid transition-all duration-300 ease-out ${
          isOpen ? 'grid-rows-[1fr] pb-3 opacity-100' : 'grid-rows-[0fr] opacity-0 invisible'
        }`}
      >
        <div className="overflow-hidden px-4">
          {/* 期間タブ */}
          <div className="flex border border-[var(--border-color)] rounded overflow-hidden mb-2">
            {GRAPH_PERIOD_OPTIONS.map(({ labelKey, value }) => (
              <button
                key={value}
                onClick={() => showPeriod(value)}
                className={`flex-1 text-[10px] py-1 transition-colors ${
                  period === value
                    ? 'bg-[var(--theme-color)] text-white font-bold'
                    : 'text-[#8b98a5] hover:bg-[var(--card-bg-color)]'
                }`}
              >
                {t(labelKey)}
              </button>
            ))}
          </div>

          {isLoaded(graph) ? (
            <>
              {/* 総ポスト数 */}
              <div className="mb-1">
                <span className="text-lg font-bold text-[#e7e9ea]">{graph.totalCount}{t('items')}</span>
                <span className="text-xs ml-1 text-[#8b98a5]">{t('graphTotal')}</span>
              </div>

              {/* グラフ */}
              <div className="text-xs mb-1 text-[#8b98a5]">{t('graphOverTime')}</div>
              <LineChart t={t} data={graph} period={period} language={language} shown={shown} onPick={onPick} />
              {onPick && graph.entries.length > 0 && <div className="text-[10px] text-[#8b98a5]">{t('graphPickHint')}</div>}

              {/* 感情グラフ */}
              {(graph.positive > 0 || graph.negative > 0) && (
                <>
                  <div className="text-xs mt-2 mb-1 text-[#8b98a5]">{t('sentiment')}</div>
                  <SentimentChart t={t} positive={graph.positive} negative={graph.negative} />
                </>
              )}
            </>
          ) : graph === 'failed' ? (
            <LoadFailed t={t} onRetry={() => void loadGraph(period)} />
          ) : (
            <GraphSkeleton label={t('loading')} />
          )}
        </div>
      </div>
    </div>
  );
};
