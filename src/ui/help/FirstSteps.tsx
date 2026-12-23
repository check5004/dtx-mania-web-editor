// はじめの案内：はじめてエディタを開いたときに、4 つの手順（聴く・置く・続きを入れる・保存）を並べて出す。
// - 使う人がやると自分で ✓ が付く（別の順でやってもよい）。× で閉じたら出さない。ヘルプ ›「はじめの案内」でいつでも出し直せる
// - PC は右のパネルのいちばん上（譜面を隠さない）。iPad・iPhone は譜面の上の端の帯に、いまの手順だけを 1 行で
// - いまの手順のボタン（▶・保存）は輪で光らせる（body の data-step。help.css）
import { useEffect, useState, type ReactNode } from 'react';
import { pl, tr } from '../../i18n';
import { useDevice } from '../../store/device';
import { stop, toast, useEditor } from '../../store/editor';
import { closeMeasureGen } from '../../store/measureGen';
import { closePhrase } from '../../store/phrase';
import { toggleVelMode } from '../../store/velocity';
import { toMeasure } from '../../dtx/base36';
import { closeSteps, doneStep, STEP_IDS, useSteps, type StepId } from '../../store/firstSteps';
import { openHelp } from '../../store/help';
import { tryCompletion, useComplete, visibleGhost } from '../../store/complete';
import { useSetupReady } from '../SetupReady';
import { Icon } from '../icons';
import { Caps } from './HelpHost';
import './help.css';

/** 使う人の操作を見て、手順に ✓ を付ける */
function useStepWatch(on: boolean) {
  useEffect(() => {
    if (!on) return;
    const un = useEditor.subscribe((s, prev) => {
      if (s.screen !== 'editor') return;
      if (s.playing && !prev.playing) doneStep('listen');
      // 履歴が 1 つ増えて、チップが増えた：置いた・候補を入れた
      if (s.past.length > prev.past.length && s.doc.chips.length > prev.doc.chips.length) {
        doneStep(s.past[s.past.length - 1]?.label.match(/TAB補完|Tab completion/) ? 'more' : 'place');
      }
      if (s.savedAt && s.savedAt !== prev.savedAt) doneStep('save');
    });
    return un;
  }, [on]);
}

interface StepText {
  title: string;
  how: ReactNode;
  /** 帯（iPad・iPhone）に出す 1 行 */
  line: string;
}

/** 続きの点線が出ている小節の数（0 は出ていない。「続きを入れる」の説明を替える） */
function useGhostBars(): number {
  useComplete();
  useEditor((s) => s.doc);
  useEditor((s) => s.playing);
  return visibleGhost()?.measures.length ?? 0;
}

/** 「試してみる」：続きの点線を出す。全部打ってある曲（デモ曲など）では、小節を空けて出す。setCleared：空けた小節の数（帯の 1 行に） */
function tryMore(touch: boolean, setCleared: (n: number) => void = () => {}) {
  // 点線は、再生中や、ベロシティの編集・小節の生成などを開いている間は出ない。
  // 止めると、譜面は次のコマで聴いていた所に落ち着くので、そのあとで点線の所へ動かす
  if (useEditor.getState().playing) {
    stop();
    requestAnimationFrame(() => tryMore(touch, setCleared));
    return;
  }
  toggleVelMode(false);
  closePhrase();
  closeMeasureGen();
  const r = tryCompletion();
  if (!r) {
    toast(tr('続きの候補を出せる所がありませんでした。空いた小節にチップを置くと出ます', 'No spot to suggest anything. Place chips in an empty measure to see it'), 'info');
    return;
  }
  // 指の端末は、帯の 1 行で伝える（知らせを重ねない）
  const n = r.to - r.from + 1;
  if (touch) setCleared(r.cleared ? n : 0);
  if (!r.cleared || touch) return;
  const [a, b] = [toMeasure(r.from), toMeasure(r.to)];
  toast(
    tr(
      `小節 ${n > 1 ? `${a}〜${b}` : a} を空けて、続きを点線で出しました。Ctrl+Z で元に戻せます`,
      `Cleared ${pl(n, 'measure')} ${n > 1 ? `${a}–${b}` : a} and drew what comes next. Ctrl+Z brings ${n > 1 ? 'them' : 'it'} back`,
    ),
    'info',
    7000,
  );
}

/** 点線を入れるボタンの名前（スマホの帯は、2 小節から「全部入れる」になる。phone/PhoneCands） */
const insertName = (bars: number, phone: boolean) => (phone && bars > 1 ? tr('全部入れる', 'Insert all') : tr('入れる', 'Insert'));

/** ghost：点線の小節の数。phone：スマホの画面（保存は絵だけのボタン） */
function stepText(id: StepId, ghost: number, phone = false): StepText {
  switch (id) {
    case 'listen':
      return {
        title: tr('聴く', 'Listen'),
        how: (
          <>
            <Caps combo="Space" /> {tr('で再生・停止。止めると青い ▶ に戻ります', 'plays and stops. Stopping returns to the blue ▶')}
          </>
        ),
        line: tr('▶ を押して聴いてみましょう', 'Press ▶ to listen'),
      };
    case 'place':
      return {
        title: tr('置く・消す', 'Place and delete'),
        how: tr('レーンをクリックで置く、ダブルクリックで消す。置くと音が鳴ります', 'Click a lane to place a chip, double-click to delete it. You hear each one'),
        line: tr('レーンをタップで置く、ダブルタップで消す', 'Tap a lane to place, double-tap to delete'),
      };
    case 'more':
      return {
        title: tr('続きを入れる', 'Let it continue'),
        how: ghost ? (
          <>
            {tr('点線が続きの候補です。', 'The dotted notes are the suggestion. ')}
            <Caps combo="Tab" /> {tr('でまとめて入れます', 'accepts them')}
          </>
        ) : (
          <>
            {tr('打つと、続きの候補が点線で出ます。', 'As you enter notes, dotted ones suggest what comes next. ')}
            <Caps combo="Tab" /> {tr('でまとめて入れます', 'accepts them')}
          </>
        ),
        line: ghost
          ? tr(`点線が続きの候補。「${insertName(ghost, phone)}」を押す`, `Dotted notes are the suggestion. Press ${insertName(ghost, phone)}`)
          : tr('打つと、続きの候補が点線で出ます', 'Dotted notes suggest what comes next'),
      };
    case 'save':
      return {
        title: tr('保存する', 'Save'),
        how: (
          <>
            <Caps combo="Ctrl+S" /> {tr('で保存。DTXMania でそのまま読めます', 'saves. DTXMania can read it as is')}
          </>
        ),
        line: phone ? tr('右上の青いボタンで保存する', 'Save with the blue button at the top right') : tr('右上の「保存」で保存する', 'Press Save at the top right'),
      };
  }
}

/** いまの手順（まだの物の、いちばん上） */
function useCurrent(): StepId | null {
  const done = useSteps((s) => s.done);
  return STEP_IDS.find((id) => !done[id]) ?? null;
}

/** いまの手順のボタンを光らせる印を body に付ける（譜面の画面にいる間だけ） */
function useSpot(id: StepId | null) {
  useEffect(() => {
    if (id) document.body.dataset.step = id;
    else delete document.body.dataset.step;
    return () => {
      delete document.body.dataset.step;
    };
  }, [id]);
}

/** PC：右のパネルのいちばん上のカード */
export function FirstStepsCard() {
  const on = useSteps((s) => s.on);
  const done = useSteps((s) => s.done);
  const cur = useCurrent();
  const ghost = useGhostBars();
  useStepWatch(on);
  useSpot(on ? cur : null);
  if (!on) return null;
  const n = STEP_IDS.filter((id) => done[id]).length;
  const all = n === STEP_IDS.length;
  return (
    <section className={`card fs ${all ? 'all' : ''}`} aria-label={tr('はじめの案内', 'First steps')}>
      <div className="fs-h">
        <b>{all ? tr('ひととおりできました', "That's the basics") : tr('はじめの案内', 'First steps')}</b>
        <span className="fs-n mono">
          {n} / {STEP_IDS.length}
        </span>
        <span className="grow" />
        <button className="ib tiny" onClick={closeSteps} aria-label={tr('閉じる', 'Close')} title={tr('閉じる（ヘルプの「はじめの案内」でまた出せます）', 'Close (bring it back from Help › First steps)')}>
          {Icon.close(13)}
        </button>
      </div>
      <div className="fs-bar" aria-hidden="true">
        <i style={{ width: `${(n / STEP_IDS.length) * 100}%` }} />
      </div>
      {all ? (
        <div className="fs-all">
          <p className="lbl">{tr('次は、キーの一覧や説明書を見てみてください。', 'Next, take a look at the shortcuts or the manual.')}</p>
          <div className="row">
            <button className="btn small" onClick={() => openHelp('keys')}>
              {Icon.keyboard(14)} {tr('キーの一覧', 'Shortcuts')}
            </button>
            <button className="btn small ghost" onClick={closeSteps}>
              {tr('閉じる', 'Close')}
            </button>
          </div>
        </div>
      ) : (
        <ol>
          {STEP_IDS.map((id, i) => {
            const t = stepText(id, ghost);
            const ok = !!done[id];
            return (
              <li key={id} className={`${ok ? 'ok' : ''} ${cur === id ? 'cur' : ''}`}>
                <span className="fs-i">{ok ? Icon.check(12) : i + 1}</span>
                <span className="fs-t">
                  <b>{t.title}</b>
                  {cur === id && <span>{t.how}</span>}
                  {cur === id && id === 'more' && !ghost && (
                    <button className="btn small fs-try" onClick={() => tryMore(false)} title={tr('続きの候補をその場で出します（全部打ってある曲では、4 小節を空けて出します）', 'Shows a suggestion right here (in a finished song it clears 4 measures first)')}>
                      {Icon.play(11)} {tr('この曲で試す', 'Try it in this song')}
                    </button>
                  )}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

/** iPad・iPhone：譜面の上の端の帯。いまの手順だけを出す */
export function FirstStepsBand() {
  const on = useSteps((s) => s.on);
  const done = useSteps((s) => s.done);
  const phone = useDevice((s) => s.phone);
  const [cleared, setCleared] = useState(0);
  const cur = useCurrent();
  // 「準備ができました」の帯と、点線の候補の帯とは重ねない
  const setup = useSetupReady();
  const ghost = useGhostBars();
  const show = on && !setup;
  useStepWatch(on);
  useSpot(show ? cur : null);
  if (!show) return null;
  const n = STEP_IDS.filter((id) => done[id]).length;
  const line = !cur
    ? tr('ひととおりできました。続きはヘルプから', "That's the basics. More in Help")
    : cur === 'more' && ghost && cleared
      ? tr(`${cleared} 小節を空けて点線を出しました。「${insertName(ghost, phone)}」で入ります`, `Cleared ${cleared} ${pl(cleared, 'measure')} and drew dotted notes. Press ${insertName(ghost, phone)}`)
      : stepText(cur, ghost, phone).line;
  return (
    <section className={`fs-band ${phone ? 'phone' : ''} ${ghost ? 'ghost' : ''}`} aria-label={tr('はじめの案内', 'First steps')}>
      <span className="fs-dots" aria-label={tr(`${STEP_IDS.length} つのうち ${n} つできました`, `${n} of ${STEP_IDS.length} done`)}>
        {STEP_IDS.map((id, i) => (
          <i key={id} className={done[id] ? 'ok' : cur === id ? 'cur' : ''}>
            {done[id] ? Icon.check(11) : i + 1}
          </i>
        ))}
      </span>
      <span className="fs-line">{line}</span>
      {cur === 'more' && !ghost && (
        <button className="t-btn fs-try" onClick={() => tryMore(true, setCleared)}>
          {tr('試す', 'Try it')}
        </button>
      )}
      <button className="t-ib" onClick={closeSteps} aria-label={tr('閉じる', 'Close')}>
        {Icon.close(phone ? 16 : 18)}
      </button>
    </section>
  );
}
