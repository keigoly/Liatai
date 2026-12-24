// src/components/home/BackToTop.tsx
// 一覧の終わりに置く、先頭へ戻るボタン。余白を空けずに、幅いっぱいにする

export const BackToTop = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button
    type="button"
    onClick={onClick}
    className="w-full h-10 flex items-center justify-center gap-1.5 text-[0.9em] font-bold text-[var(--theme-color)] hover:bg-[var(--card-bg-color)] transition-colors"
  >
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19V5M5 12l7-7 7 7" /></svg>
    <span>{label}</span>
  </button>
);
