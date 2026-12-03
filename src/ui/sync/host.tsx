// PC どうしの同期の画面を出す所（同期をはじめる窓・始めたあとの設定・記録）。App に 1 つ置く（ダイアログより下に描く）。
import { useEffect } from 'react';
import { openSyncPanel, usePcSync } from '../../sync/store';
import { LogDrawer } from './log';
import { SetupPanel } from './setup';
import { SyncWizard } from './wizard';

export function PcSyncHost() {
  const panel = usePcSync((s) => s.panel);
  useEffect(() => {
    if (!panel) return;
    const onKey = (e: KeyboardEvent) => {
      // 確認のダイアログが上に出ているときは、そちらが閉じる
      if (e.key !== 'Escape' || document.querySelector('.modal-back:not(.ps-back)')) return;
      e.stopPropagation();
      openSyncPanel(null);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [panel]);
  if (panel === 'log')
    return (
      <>
        <div className="ps-drawer-back" onClick={() => openSyncPanel(null)} />
        <LogDrawer />
      </>
    );
  if (panel === 'setup')
    return (
      <div className="modal-back ps-back" onMouseDown={(e) => e.target === e.currentTarget && openSyncPanel(null)}>
        <SetupPanel />
      </div>
    );
  // 同期をはじめる窓は、外を押しても閉じない（途中の様子を残す。「やめる」か × で閉じる）
  if (panel === 'wizard')
    return (
      <div className="modal-back ps-back">
        <SyncWizard />
      </div>
    );
  return null;
}
