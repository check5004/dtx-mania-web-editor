import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { isStandalone, onDisplayModeChange } from './pwa/display';
import { initPwa } from './store/pwa';
import './styles.css';
import './tablet.css';
import './phone.css';
import './nxlib.css';
import './sync.css';

// ホーム画面に追加できるアプリにする（オフラインで開ける・新しい版の知らせ・インストール）
initPwa();

// index.html の題は検索で見つけてもらうための長い物。アプリの窓（インストール・ホーム画面）では窓の上に出るので、名前だけにする
const PAGE_TITLE = document.title;
const showTitle = (app: boolean) => {
  document.title = app ? 'DTX Web Editor' : PAGE_TITLE;
};
showTitle(isStandalone());
onDisplayModeChange(showTitle);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
