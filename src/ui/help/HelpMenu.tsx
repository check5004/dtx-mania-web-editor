// ヘルプの項目。上のメニューの「ヘルプ」（PC・iPad・iPhone の ☰）と、ホームの右上の「ヘルプ」で同じ物を出す。
import { useEffect, useRef, useState } from 'react';
import { tr } from '../../i18n';
import { menuKey } from '../../help/shortcuts';
import { useDevice } from '../../store/device';
import { useEditor } from '../../store/editor';
import { openHelp, restartSteps } from '../../store/help';
import { APP_VERSION } from '../../store/pwa';
import { openDemoSong } from '../../app/demoSong';
import { manualUrl } from '../HomeLinks';
import { Icon } from '../icons';
import type { MenuEntry } from '../MenuBar';
import './help.css';

/** 上のメニューの「ヘルプ」の中身 */
export function helpMenuItems(tablet: boolean): MenuEntry[] {
  return [
    { label: tr('説明書を開く ↗', 'Open the manual ↗'), run: () => void window.open(manualUrl(), '_blank', 'noreferrer') },
    { label: tablet ? tr('操作の一覧…', 'Controls…') : tr('キーの一覧…', 'Keyboard shortcuts…'), key: tablet ? undefined : menuKey('help'), run: () => openHelp('keys') },
    { label: tr('はじめの案内を出す', 'Show first steps'), run: restartSteps },
    { label: tr('デモ曲を開く', 'Open the demo song'), run: () => void openDemoSong() },
    '-',
    { label: tr(`この版で増えたこと…（v${APP_VERSION}）`, `What's new… (v${APP_VERSION})`), run: () => openHelp('news') },
    { label: tr('不具合・要望を送る…', 'Report a problem or an idea…'), run: () => openHelp('report') },
  ];
}

/** ホームの右上の「ヘルプ」（ホームにはメニューが無いので） */
export function HelpButton({ look = 'pc' }: { look?: 'pc' | 'tablet' | 'phone' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const hasDoc = useEditor((s) => s.doc.chips.length > 0);
  const tablet = useDevice((s) => s.tablet);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('pointerdown', out, true);
    window.addEventListener('keydown', esc);
    return () => {
      window.removeEventListener('pointerdown', out, true);
      window.removeEventListener('keydown', esc);
    };
  }, [open]);
  const go = (run: () => void) => () => {
    setOpen(false);
    run();
  };
  const s = tablet ? 18 : 15;
  return (
    <div className={`hp-menu ${tablet ? 'tablet' : ''}`} ref={ref}>
      <button className={look === 'pc' ? 'btn small ghost' : look === 'phone' ? 't-ib' : 't-btn ghost'} onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-haspopup="menu" aria-label={tr('ヘルプ', 'Help')} title={tr('ヘルプ', 'Help')}>
        {Icon.help(look === 'pc' ? 15 : 20)}
        {look !== 'phone' && <span>{tr('ヘルプ', 'Help')}</span>}
      </button>
      {open && (
        <div className="hp-menu-pop" role="menu">
          <a role="menuitem" href={manualUrl()} target="_blank" rel="noreferrer" onClick={() => setOpen(false)}>
            {Icon.book(s)}
            <span className="t">{tr('説明書を開く', 'Open the manual')}</span>
            {Icon.external(12)}
          </a>
          <button role="menuitem" onClick={go(() => openHelp('keys'))}>
            {Icon.keyboard(s)}
            <span className="t">{tablet ? tr('操作の一覧', 'Controls') : tr('キーの一覧', 'Keyboard shortcuts')}</span>
            {!tablet && <span className="k">{menuKey('help')}</span>}
          </button>
          <button role="menuitem" onClick={go(() => void openDemoSong())}>
            {Icon.drum(s)}
            <span className="t">{hasDoc ? tr('デモ曲を開く', 'Open the demo song') : tr('デモ曲で試す', 'Try the demo song')}</span>
          </button>
          <hr />
          <button role="menuitem" onClick={go(() => openHelp('news'))}>
            {Icon.gift(s)}
            <span className="t">{tr('この版で増えたこと', "What's new")}</span>
            <span className="k">v{APP_VERSION}</span>
          </button>
          <button role="menuitem" onClick={go(() => openHelp('report'))}>
            {Icon.mail(s)}
            <span className="t">{tr('不具合・要望を送る', 'Report a problem or an idea')}</span>
          </button>
        </div>
      )}
    </div>
  );
}
