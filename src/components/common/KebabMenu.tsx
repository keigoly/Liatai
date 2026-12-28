// src/components/common/KebabMenu.tsx
// 「⋮」のボタンと、押すと出るメニュー。
// 一覧の中に重ねると、一覧の枠の端で切れて押せなくなるので、画面の一番手前（top layer）に出す

import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';

interface KebabMenuProps {
  /** ボタンとメニューの名前。 */
  label: string;
  iconSize: number;
  className: string;
  menuClassName: string;
  /** メニューの中身。どれを押しても、メニューは閉じる。 */
  children: ReactNode;
}

/** ボタンの下に、右端をそろえて出す。下に入りきらない時は、上に出す。 */
const placeMenu = (menu: HTMLDialogElement, button: HTMLElement) => {
  const { top, bottom, right } = button.getBoundingClientRect();
  const { width, height } = menu.getBoundingClientRect();
  const y = bottom + height <= window.innerHeight ? bottom : Math.max(0, top - height);
  // 画面を横に並べて縮めている時は、指定した長さも縮む。縮める前の長さに直して渡す（Chrome 127 までは、測った値が、もう縮める前の長さになっている）
  const zoom = menu.currentCSSZoom ?? 1;
  menu.style.left = `${(right - width) / zoom}px`;
  menu.style.top = `${y / zoom}px`;
};

export const KebabMenu = ({ label, iconSize, className, menuClassName, children }: KebabMenuProps) => {
  const [isOpen, setIsOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDialogElement>(null);

  useLayoutEffect(() => {
    const [button, menu] = [buttonRef.current, menuRef.current];
    if (!button || !menu) return;
    if (!menu.open) menu.showModal();
    placeMenu(menu, button);
    // 枠の大きさが変わると、ボタンの場所も変わる
    const close = () => menu.close();
    window.addEventListener('resize', close);
    return () => window.removeEventListener('resize', close);
  }, [isOpen]);

  return (
    <>
      <button
        ref={buttonRef} type="button" title={label} aria-label={label} aria-haspopup="dialog" aria-expanded={isOpen}
        onClick={(e) => { e.stopPropagation(); setIsOpen(true); }}
        className={className}
      >
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="2" /><circle cx="12" cy="6" r="2" /><circle cx="12" cy="18" r="2" /></svg>
      </button>
      {isOpen && (
        // 外側を押した時も、ここに届く（後ろにある物は押されない）
        <dialog
          ref={menuRef} aria-label={label} onClose={() => setIsOpen(false)}
          onClick={(e) => { e.stopPropagation(); e.currentTarget.close(); }}
          className={`fixed inset-auto top-0 left-0 m-0 backdrop:bg-transparent ${menuClassName}`}
        >
          {children}
        </dialog>
      )}
    </>
  );
};
