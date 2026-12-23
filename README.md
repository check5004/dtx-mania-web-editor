<p align="center">
  <b>English</b> · <a href="README.ja.md">日本語</a>
</p>

<p align="center">
  <img src="docs/readme/hero.svg" alt="DTX Web Editor — write drum charts by ear, right in your browser. A free drum chart editor for DTXMania">
</p>

<p align="center">
  <a href="https://dtxeditor.tates.app/"><img src="docs/readme/open.svg" alt="Open the app (free)" width="300"></a>
</p>

<p align="center">
  <b>Nothing to install, no sign-up.</b> Your songs and charts stay on your device (and in your own Google Drive if you connect it). Nothing is sent to the developer.<br>
  Works on PC (Chrome or Edge recommended), iPad and iPhone. The app speaks English and Japanese.<br>
  <sub>An unofficial tool for DTXMania, not affiliated with its developers. See <a href="#credits-and-rights">Credits and rights</a>.</sub>
</p>

<p align="center">
  🥁 Play your charts in <b><a href="#play-your-charts-in-dtxmaniast">DTXManiaST</a></b>, a free drum game and practice app by the author of this editor (Windows, macOS and Linux).
</p>

<p align="center">
  <img src="docs/readme/shots/editor.png" alt="The editor. A 10-lane chart in the middle, the hits and spectrum of the original song to its right, and a track for each instrument below">
  <br>
  <sub>Looping the chorus of the demo song “Neon Skyline” from A to B (an original song made for this editor; “Open the demo” on the home screen opens it)</sub>
</p>

## What it does

<table>
<tr>
<td width="33%" valign="top">
<b>🎧 Helps you transcribe by ear</b><br>
Loop, slow down, and listen to just one frequency band. A transcription AI running in your browser lines up the drum hits of the original song beside the chart.
</td>
<td width="33%" valign="top">
<b>⌨️ Writes ahead of you</b><br>
Tab completion predicts what comes next from the measures you've written. Press ✨ for an idea for a whole measure.
</td>
<td width="33%" valign="top">
<b>🎚️ Splits the instruments</b><br>
Split the song into drums, bass, vocals and other. Listen to only the drums, or use the mix without drums as the BGM.
</td>
</tr>
<tr>
<td valign="top">
<b>🥁 The same 10 lanes as DTXMania</b><br>
All four cymbals (left and right cymbals, hi-hat and ride) and the left pedal. 28 drum kits.
</td>
<td valign="top">
<b>🤖 Makes difficulties with AI</b><br>
Makes EXTREME, ADVANCED and BASIC from MASTER in one go. Compare them side by side by ear and fix them.
</td>
<td valign="top">
<b>💾 Plays in DTXMania as is</b><br>
The DTX files (Shift_JIS), set.def and the sounds you used go into the song folder, ready to drop into DTXMania.
</td>
</tr>
</table>

## Getting started

<p align="center"><img src="docs/readme/steps.svg" alt="1. Open it in your browser 2. Add a song 3. Write and save"></p>

1. **[Open it in your browser](https://dtxeditor.tates.app/)**  The app starts in English. To switch to Japanese, use “日本語” at the top right of the home screen (or View in the menu, or Language in Settings).
2. **Add a song**  Drop the audio of the original song (WAV, OGG or MP3; for a video such as an MP4, its audio is used) onto the home screen and press “Set it up”. The title, tempo and start of the song, the song select preview (chorus), a BGM without drums and the hits of the original are all prepared, and a chart opens ready for you to place notes. If you drop stems split with an app like Moises all together (finer splits such as kick, snare or two vocal stems work too), stem separation is skipped and it's ready in about 30 seconds. For a song you already have, “Open a song folder” loads the DTX together with its sounds.
3. **Write and save**  <kbd>Ctrl</kbd>+<kbd>S</kbd> saves to the song folder. Put it in DTXMania's song folder (such as DTXFiles) and play.

**No song at hand? You can still try it.**  “Open the demo” on the home screen opens a demo song with four difficulties and stems (about 4.5 MB). The first time you open the editor, a short guide walks you through listening, placing notes, letting the chart continue and saving. When you're not sure how to do something, press <kbd>F1</kbd> or <kbd>?</kbd> for the shortcuts, or open Help in the menu for the manual and what's new.

<details>
<summary><b>Set up for me</b></summary>
<p align="center"><img src="docs/readme/shots/setup.png" alt="The Set up for me screen. The original song file, what to do (title, artist and images; tempo and where the song starts; preview (chorus); stem separation; drum hits), the first difficulty, and the Enter it myself and Set it up buttons"></p>
<p align="center"><img src="docs/readme/shots/setup-ready.png" alt="The editor that opened when setup finished. An All set banner at the top lists what was made, with buttons to listen to the tempo with clicks and fix it with ×2, ÷2 or one beat earlier or later"></p>

Everything starts checked, so just uncheck what you want to skip. While you wait, and after the editor opens, you can listen to the detected tempo with a click and fix it by doubling, halving or shifting it by one beat. Works on iPad and iPhone too.
</details>

<details>
<summary><b>The home screen</b></summary>
<p align="center"><img src="docs/readme/shots/home.png" alt="The home screen. Recent songs, three ways to start (from the song audio file, open a song folder, from an empty chart), and a way to work with all your DTXMania songs"></p>
</details>

<details>
<summary><b>Basic controls (PC)</b></summary>

| To do this | Do this |
| --- | --- |
| Place / delete | Click a lane to place, double-click to delete. Hold <kbd>Shift</kbd> for an open hi-hat or the left bass drum (on a cymbal lane, a choke) |
| Place with keys | <kbd>A</kbd> <kbd>S</kbd> <kbd>Z</kbd> <kbd>D</kbd> <kbd>G</kbd> <kbd>F</kbd> <kbd>H</kbd> <kbd>J</kbd> <kbd>K</kbd> <kbd>L</kbd> are LC HH LP SD HT BD LT FT CY RD (placed at the cursor) |
| Right-click | On a chip: velocity, hi-hat open or closed, lane, delete. On an empty spot: switch the grid |
| Select / move | Drag over an empty area to select. Move chips by dragging them or with the arrow keys. <kbd>Ctrl</kbd>+<kbd>C</kbd> / <kbd>V</kbd> to copy |
| Listen | <kbd>Space</kbd> plays and stops (stopping goes back to the blue ▶). <kbd>Shift</kbd>+<kbd>Space</kbd> stops right where you are |
| Listen over and over | “Loop” in the top bar (<kbd>/</kbd>) loops the measure at ▶. A and B (<kbd>I</kbd>, <kbd>O</kbd>) loop any range |
| Undo | <kbd>Ctrl</kbd>+<kbd>Z</kbd> (as many times as you like; the clock button jumps anywhere in the history) |
| Save | <kbd>Ctrl</kbd>+<kbd>S</kbd> |
| Go back a screen | The browser's Back button (<kbd>Alt</kbd>+<kbd>←</kbd>): from pages such as Settings to the chart, and from the chart to the song list or home |
| Look up a key | <kbd>F1</kbd> or <kbd>?</kbd>, from any screen (search with words such as “duplicate” or “loop”) |

</details>

## Transcribe by ear

<p align="center"><img src="docs/readme/ear-copy.svg" alt="When you play, the waveform of the original song and the hits the transcription AI picked out line up beside the chart, and you place chips on the hits"></p>

- **Slowly, over and over**  A–B loop, slow playback (25, 50 or 75%, without changing the pitch), and listening to only the low (kick), mid (snare, toms) or high (hi-hat, cymbals) band. Mute and solo for each lane, too.
- **Hits in the original**  A transcription model running in your browser picks out the bass drum, snare, tom, hi-hat and cymbal hits from the original and lines them up to the right of the chart. The audio never leaves your browser.
- **Waveform and spectrum**  Shows the waveform or the spectrum of the original on the same time ruler as the chart.
- **Watches the timing**  Tells you when the chips you placed are off from the hits in the original, and whether it's the start position or a different BPM.
- **Tempo matching**  BPM estimation, tap tempo, and lining up the start of measure 1. For songs whose tempo changes along the way, drag the bar lines to match.
- **A YouTube video alongside**  Plays a performance video in sync with the chart (in Chrome or Edge, it also lines it up with the original automatically). To read the score in a drum-cover video, put it beside the chart, enlarge it (Y), or pop it out into an always-on-top window (Chrome and Edge).

<details>
<summary><b>The Tempo & start position screen</b></summary>
<p align="center"><img src="docs/readme/shots/tempo.png" alt="The Tempo and start position screen. A tempo map of the whole song, a zoomed waveform to set the start of measure 1, and BPM estimates"></p>
</details>

## Write

### Tab completion

<p align="center"><img src="docs/readme/tab-complete.svg" alt="What comes after the 2 measures you wrote appears dotted, and the Tab key inserts it all"></p>

As you place chips, what comes next appears dotted in the empty measures ahead. Just like completion in a code editor, <kbd>Tab</kbd> inserts it all, <kbd>Shift</kbd>+<kbd>Tab</kbd> inserts one measure, and <kbd>Esc</kbd> dismisses it. The ideas are copied from measures you've already written in this song (a part that follows the same flow as what came just before, or a part that sounds the same in the original, such as the first chorus → the second chorus). Where an idea can't be heard in the original, an orange frame marks it as “Check”.

<p align="center"><img src="docs/readme/shots/tab.png" alt="Tab completion in the editor. Dotted ideas in measures 022–024 and the Tab Insert measure 022–024 badge" width="720"></p>

### ✨ Measure generation

Press ✨ on a bar line for ideas for that measure. Switch between “Copy” (a similar measure in this song), “Detected” (from the hits in the original) and “Make with AI” (needs a key) with <kbd>Tab</kbd>, and press <kbd>Enter</kbd> to insert one. You can play with the idea in place and check it by ear.

<p align="center"><img src="docs/readme/shots/gen.png" alt="Measure generation. A Copy 030 idea shown dotted in measure 022" width="720"></p>

### 10 lanes, 4 cymbals

<p align="center"><img src="docs/readme/lanes.svg" alt="A chart with the same 10 lanes as DTXMania, and a drum kit seen from above whose pieces light up when hit"></p>

The same 10 lanes as DTXMania (LC HH LP SD HT BD LT FT CY RD). You can also write open hi-hats, the left bass drum, snare rim shots (cross-stick) and cymbal chokes (where you grab a cymbal to stop it; recorded when you grab a cymbal on your e-drums). The lane order can be rearranged to match how your DTXMania shows them.

### Velocity, flams and e-drums

- **Velocity**  DTX has no per-hit velocity, so the editor makes sounds (WAV) at different volumes automatically and uses the right one for each hit. <kbd>V</kbd> edits velocity, and the pencil or a straight line (crescendo) changes many at once.
- **Flams**  A chip with a grace note can be treated as a single hit.
- **Record with e-drums or the keyboard**  Play along while it plays back, and your hits snap to the grid. While looping, each pass layers on top of the last (e-drums use Web MIDI, in Chrome or Edge on a PC).

<details>
<summary><b>The velocity editing screen</b></summary>
<p align="center"><img src="docs/readme/shots/velocity.png" alt="Velocity editing. A velocity column appears to the right of the chart, and the right panel changes the velocity of the selected chips"></p>
</details>

## Shape the sound

### Stem separation

<p align="center"><img src="docs/readme/stems.svg" alt="Split the original song into drums, bass, vocals and other, and hear only the drums or everything without the drums"></p>

Splits the original song into drums, bass, vocals and other (some models add guitar and piano) inside your browser. It runs on the GPU (WebGPU, in Chrome or Edge), and the lighter models run without one. Each stem gets its own track with mute, solo and volume, and the mix without drums can become the BGM as is. You can also add files split with stem separation software.

<p align="center"><img src="docs/readme/shots/stems.png" alt="The Stems and mix screen. Waveforms of the drums, bass, vocals and other, and export"></p>

### Drum kits and the sound library

- **28 built-in kits**  Standard, rock, metal, jazz, funk, electro, 8-bit, FM synth and more. They use GeneralUser GS and CC0 sounds, so you can include them in charts you share. When saving, only the sounds you used are written to the song folder.
- **Sound library**  Import sounds from the DTX song folders you have and build your own library, with automatic instrument detection, a search for similar sounds, and “song kits” that gather the sounds of a song.
- **Special notes and cutting out sounds**  Write sounds such as claps as their own kinds of notes. Cut sounds out of a stem or the original and use them as lane sounds.

<details>
<summary><b>The sound library screen</b></summary>
<p align="center"><img src="docs/readme/shots/library.png" alt="The sound library. A list of sounds you can filter by instrument and audition"></p>
</details>

### Chip effects

Draw high-cut, low-cut and pitch curves across the song, and the chips under them get sounds made with that effect (muffled in the pre-chorus and opening up in the chorus, for example). When you save, the processed sounds are written to the song folder too, so DTXMania plays the very same sounds.

<p align="center"><img src="docs/readme/shots/fx.png" alt="Effect editing. A high-cut curve drawn over the spectrum, with the frequency shown on each chip"></p>

## Check

- **DTXMania-style preview**  <kbd>P</kbd> opens it in the right panel, <kbd>Shift</kbd>+<kbd>P</kbd> full screen. Chips fall to the judgment line as the song plays.
- **Unplayable spots**  Warns about hits that would need three hands, feet that can't keep up, the hi-hat open and closed at once, and rolls that are too fast.
- **Level estimate**  Computes a guide level from the number of notes, density, simultaneous hits and hand movement (an AI rating is available too).

<p align="center"><img src="docs/readme/shots/preview.png" alt="DTXMania-style preview. Chips fall to the judgment line in the right panel"></p>

## Make with AI

<p align="center"><img src="docs/readme/ai-difficulty.svg" alt="Makes EXTREME 6.19, ADVANCED 5.70 and BASIC 5.17 from MASTER (Lv 7.45). The snare on 2 and 4 and other key notes stay, and each step thins out the rest"></p>

- **AI difficulty generator**  Takes the open chart as MASTER and makes EXTREME, ADVANCED and BASIC in one go. Chips are dropped in an “order to leave out” decided by each note's musical role and how strong its beat is, applied the same way across the whole song, so the same patterns get easier the same way everywhere. The AI explains the plan and rates the levels. Compare the difficulties side by side by ear, fix them by hand, then add them to the editor. Without a key, the rules alone can make them.
- **Look up song info**  Looks up the title, artist, BPM, jacket and more from the file name and tags of the original song, and fills them in (without a key, from the tags and iTunes; with a key, the AI also searches the web).
- **Phrase ideas, AI measure ideas and level rating**  Ideas for fills and grooves, and a level rating measured against similar charts you have.

The AI features use [OpenRouter](https://openrouter.ai/). Enter your key in Settings › AI; it's saved only in this browser. What goes to the AI is what each request needs, such as the features of the chart, the order of the chips, the hits as numbers and the song info, never the audio itself. If you're new to OpenRouter, “Set up AI (about 5 min)” on the “AI (OpenRouter)” card on the home screen walks you from making an account to pasting the key, with animated screens.

<p align="center"><img src="docs/readme/shots/ai.png" alt="The AI difficulty generator. Charts for the 4 difficulties side by side, with the plan and the check results on the right"></p>

<details>
<summary><b>The Song info screen</b></summary>
<p align="center"><img src="docs/readme/shots/songinfo.png" alt="The Song info screen. Title, artist, level, preview, jacket and more"></p>
</details>

## Save for DTXMania

<p align="center"><img src="docs/readme/save-nx.svg" alt="Ctrl+S puts set.def, the DTX files of 4 difficulties, the song, the preview, the jacket and the sounds used into the song folder, and it becomes a DTXMania song"></p>

- DTX files are written in Shift_JIS with CRLF line endings (a form DTXMania reads as is). The difficulty list (set.def) is made too.
- Add a difficulty with “+” next to the difficulty tabs. Start from a copy of the current chart, an empty chart or the AI difficulty generator. It goes into set.def as well, so it shows up on DTXMania's song select.
- Only the sounds you used are written to the song folder. File names with characters DTXMania can't read are renamed, and if the song select preview is empty, the original song is used.
- The song select preview can also be cut from the chorus with “Make from the chorus…” in Song info (it finds the chorus; audition the candidates and pick one, no AI or key needed).
- Chrome and Edge save straight into the song folder. Other browsers, iPad and iPhone save as a ZIP or a download.
- Lines the editor doesn't use (#RANDOM, BGA, guitar and bass chips and so on) are kept as they are. Charts made with DTXCreator open too.
- Songs are saved in the browser automatically, audio included, so after a reload you can carry on from “Recent songs”. You can also save to Google Drive and continue on another device.
- In Chrome or Edge on a PC, let it remember your DTXMania folder (where the .exe is, or DTXFiles) and you can open and fix the songs in your game from a list with images, difficulties and levels. It also reads songs whose title folder is doubled, and checks for things that trouble DTXMania, such as a missing set.def or missing files. New songs can be saved into a BOX you choose. Only the folders of songs you save go to Google Drive (details in the [manual (Japanese)](docs/manual.md#dtxmania-の曲pc)).
- If you play DTXMania on more than one PC, Google Drive can sync them. Any number of PCs works, and every PC can both make charts and play them. Charts fixed on any PC and records from any PC reach DTXMania on your other PCs, and work done at the same time is merged automatically (if the same chart was fixed in two places, the newer one is kept and the other is saved as a backup). Before you start, you can see what will happen and check your Drive space (details in the [manual (Japanese)](docs/manual.md#pc-どうしの同期google-drive)).

## Play your charts in DTXManiaST

<p align="center">
  <a href="https://dtxmaniast.tates.app/"><img src="docs/readme/game/play.webp" width="800" alt="DTXManiaST playing “Neon Skyline”: notes come down ten coloured lanes onto the judgement line, PERFECT pops up as they are hit and the combo counts up"></a>
  <br>
  <sub>“Neon Skyline”, the demo song of this README, played in DTXManiaST</sub>
</p>

<p align="center">
  <a href="https://github.com/check5004/DTXManiaST/releases/latest/download/DTXManiaST-Setup.exe"><img src="docs/readme/game-download.svg" alt="Download DTXManiaST for Windows (free)"></a>
</p>

[DTXManiaST](https://dtxmaniast.tates.app/) is a free, drums-only game and practice app for DTX charts. An unofficial side project made by a fan of DTXMania, the author of this editor. Song folders you save here play there as they are. It's a beta until version 1.0, in English and Japanese, and it contains no DTXMania code.

- **Made for e-drums**  Plug in your kit by USB-MIDI. Hi-hat openness, cymbal chokes, rim shots, cross-sticks and velocity are read, and the keyboard works too.
- **Practice the parts you miss**  Loop a few bars and climb from 70% to 100% speed. Every note you play is recorded, and the result shows your weak bars, weak phrases and timing habits. There are ten ways to practise a song, and 118 short drills that need no song.
- **Made to work with this editor**  Charts you make here play there as they are (the two stay compatible through the DTX format and shared test charts). DTXManiaST can also open this editor from Config › Songs › Open Chart Editor. In Song info, you can also choose which extra lane (up to 2) splash, china, cowbell and other special sounds get in DTXManiaST, and which ride sounds are bell (cup) hits.

The installer is for Windows (64-bit). It isn't code-signed yet, so if Windows says it protected your PC, click More info, then Run anyway. The macOS (Apple silicon) and Linux builds are on its [releases page](https://github.com/check5004/DTXManiaST/releases/latest), but so far they have only been checked by automated tests. The app's home screen has a card for DTXManiaST too.

## iPad and iPhone too

<p align="center"><img src="docs/readme/shots/devices.png" alt="The iPad in landscape with the pads open, and two iPhone screens in portrait (the chart and the pads)"></p>

On touch devices, the tablet or phone layout opens automatically (you can switch it with Touch in Settings). Portrait and landscape both work.

| To do this | PC | iPad | iPhone |
| --- | --- | --- | --- |
| Place | Click | Tap | Check it in the bubble above your finger, then lift |
| Delete | Double-click | Double-tap | Double-tap |
| Menu | Right-click | Long press | Long press (opens from the bottom) |
| Scroll / zoom | Wheel / <kbd>Ctrl</kbd>+wheel | Swipe (flick for momentum) / pinch | Swipe / pinch |
| Undo / redo | <kbd>Ctrl</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Y</kbd> | Two-finger tap / three-finger tap | Two-finger tap / three-finger tap |
| Play notes in | Keyboard, e-drums | Pads (audition, step, record) | The Pads tab |

On iPad and iPhone, choosing folders, e-drums (Web MIDI) and automatic YouTube syncing aren't available. Open songs as a ZIP and take them out as a ZIP (they're also saved in the browser automatically). The iPhone doesn't do stem separation either, so bring songs you split on a PC or iPad.

<details>
<summary><b>Touch gesture rules (design boards made when building the tablet and phone versions, in Japanese)</b></summary>
<p align="center"><img src="docs/readme/design/tablet-touch.png" alt="Touch rules for the tablet version: tap target sizes, a table of finger gestures, how panels open, what the iPad can't do and the alternatives, and the input pads"></p>
<p align="center"><img src="docs/readme/design/phone-touch.png" alt="Touch rules for the phone version: how the width and height are divided, placing notes with the bubble, a table of finger gestures for PC, tablet and phone, and what the phone leaves out"></p>
</details>

## Use it as an app

- **iPad and iPhone**  In Safari, tap Share › “Add to Home Screen”. It becomes a full-screen app without the browser bars.
- **PC**  “Install” in the address bar of Chrome or Edge makes it an app with its own window.
- Once you've opened it, it opens without a network connection too (AI, song info lookup and YouTube need the network). New versions install automatically when you open it.

## FAQ

<details>
<summary><b>Is it free? Where does my song data go?</b></summary>

It's free. Songs, charts and sounds are handled only in your browser, in the folders you choose, and in your Google Drive if you connect it. The developer runs no server and receives nothing. Other services are used only by the features that need them:

- **AI (OpenRouter)**  The features of the chart, the order of the chips, the hits as numbers and song info such as the title, sent with your own key. Never the audio.
- **Song info lookup (Apple's iTunes Search API)**  The title and artist (or the file name when there are none). This works without an AI key too, for example in “Set up for me”.
- **YouTube**  When you enter a YouTube URL, its player and the video's title and thumbnail are loaded.
- **Hugging Face**  The models for transcription and stem separation are downloaded from there the first time you use them. None of your data is sent.
- **GitHub (reporting a problem or an idea)**  When you press “Open on GitHub”, an Issue page opens with the text you wrote and the six details shown in the window (app version, browser and so on).

The screen fonts come from Google Fonts, and the app is served from GitHub Pages. Details are in the [Privacy Policy](https://dtxeditor.tates.app/privacy.html?lang=en).

</details>

<details>
<summary><b>Which browser should I use?</b></summary>

On a PC, Chrome or Edge is best. Saving straight into the song folder, e-drums, stem separation on the GPU and automatic YouTube syncing work only in Chrome and Edge. On iPad and iPhone, use Safari.

</details>

<details>
<summary><b>Do I need an AI key?</b></summary>

No. Transcription assist, Tab completion, measure generation (Copy and Detected), the AI difficulty generator (with the rules only) and song info lookup (from the tags and iTunes) all work without a key. A key adds AI ideas, a web search for song info and AI level ratings. Buttons that need a key show a key icon; press one to see what the key adds and a link to the setup guide.

</details>

<details>
<summary><b>DTXMania can't read my chart, or no sound plays</b></summary>

Put the saved song folder as it is into DTXMania's song folder (such as DTXFiles). Charts are saved in Shift_JIS, and file names with characters Shift_JIS can't hold (♡, emoji and so on) are fixed when saving. If it still can't be read, please open an Issue with the chart and the song folder.

</details>

<details>
<summary><b>Where do I send a problem or an idea?</b></summary>

Write it in Help › “Report a problem or an idea” in the menu (on the home screen, Help is at the top right). A GitHub Issue page opens with your text and six details that help track it down, so you can check it before sending. Song names, charts, audio and AI keys are never included. You need a GitHub account, and anyone can read what you send. You can also open an [Issue](https://github.com/check5004/dtx-mania-web-editor/issues) directly.

</details>

## More

- [Manual (every feature, in Japanese)](docs/manual.md) … details on placing notes, transcription, velocity, stems, kits, AI, iPad and iPhone
- [How transcription accuracy is measured, and the results (Japanese)](docs/bench.md)
- [Notes on Safari and iPad (Japanese)](docs/safari.md)
- [How saving to Google Drive works (Japanese)](docs/drive.md)
- [Privacy Policy](https://dtxeditor.tates.app/privacy.html?lang=en) · [Terms of Use](https://dtxeditor.tates.app/terms.html?lang=en)
- [DTXManiaST](https://dtxmaniast.tates.app/) … the author's free, drums-only game and practice app for DTX charts (Windows, macOS and Linux)
- [Third-party notices](public/THIRD-PARTY-NOTICES.txt) … the copyright notices and licenses of the libraries in the app

## Credits and rights

DTX Web Editor is an unofficial tool for DTXMania, made by a fan. It isn't affiliated with or endorsed by the developers of DTXMania. Thanks to FROM, who made DTXMania and the DTX format, and to everyone who has kept DTXMania going.

- **The code**  Under the [MIT License](LICENSE). The models, kit sounds and libraries below have their own licenses.
- **Drum transcription**  A model that converts [ADTOF](https://github.com/MZehren/ADTOF) (M. Zehren, M. Alunno, P. Bientinesi) to ONNX ([thebluescreen/adtof-drums-onnx](https://huggingface.co/thebluescreen/adtof-drums-onnx), CC BY-NC-SA 4.0). Its license is non-commercial only, so turn transcription off for commercial use.
- **Stem separation**  BS-RoFormer SW (jarredou; BS-RoFormer by W.-T. Lu et al.) and SCNet XL and small (SCNet by W. Tong et al.), prepared for the browser by [unblend](https://github.com/Ryan5453/unblend) (R. Fahey) and downloaded from [its Hugging Face page](https://huggingface.co/Ryan5453/unblend). The weights' licenses aren't clear (that page marks BS-RoFormer SW as CC BY-NC-SA 4.0 and gives none for SCNet, and unblend's own list calls both unlicensed), so use stem separation only for non-commercial personal use.
- **Built-in kit sounds**  GeneralUser GS (S. Christian Collins), CC0 sound sources (Karoryfer Samples, FreePats, Sonic Pi and others) and sounds synthesized by this editor (CC0). Where each sound comes from is listed in [public/kits/CREDITS.txt](public/kits/CREDITS.txt).
- **Libraries**  React, Zustand, Immer, fflate, ONNX Runtime Web and wasm-media-encoders (with Xiph.Org's libvorbis and libogg for Ogg Vorbis), under the MIT, BSD, Apache 2.0 and other licenses. Their notices are in [public/THIRD-PARTY-NOTICES.txt](public/THIRD-PARTY-NOTICES.txt), which is served with the app too.
- **Fonts**  IBM Plex Sans JP and JetBrains Mono (SIL Open Font License), loaded from Google Fonts.
- **Online services**  Google Drive, YouTube, OpenRouter and Apple's iTunes Search API are used only by the features that need them, under their own terms ([Terms of Use](https://dtxeditor.tates.app/terms.html?lang=en), [Privacy Policy](https://dtxeditor.tates.app/privacy.html?lang=en)).
- **What you bring in**  Original songs, videos and sounds taken from other songs belong to their rights holders, so respect their rights when you share charts. The built-in kit sounds can go into shared charts as they are.
- **Demo song**  “Neon Skyline” and its jacket, in the app's “Open the demo” and in the README screenshots, were made for this editor (it isn't a real song).
- **DTXManiaST pictures**  The gameplay pictures of DTXManiaST, in this README and on the app's home screen, are made from the screenshots in [DTXManiaST's README](https://github.com/check5004/DTXManiaST). The game's artwork is under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (credit: DTXManiaST).

If you hold rights to anything here and want it changed or removed, please open an [Issue](https://github.com/check5004/dtx-mania-web-editor/issues).

## For developers

Built with React, TypeScript and Vite.

```sh
npm install
npm run dev      # dev server (http://localhost:5173/)
npm test         # tests (including checks for code that breaks on Safari)
npm run build    # type check and build
npm run deploy   # run the tests and the build, then publish to gh-pages
```

The folder layout and design notes are in [the “開発” (development) section of the manual](docs/manual.md#開発) (Japanese), and the working rules are in [CLAUDE.md](CLAUDE.md). The README comes in English (README.md) and Japanese (README.ja.md); its diagrams and screenshots are rebuilt in both languages with `scripts/readme/`. The app icon is rebuilt with `scripts/icon-art.mjs` and `scripts/make-pwa-images.mjs`. After adding or updating dependencies, rebuild the third-party notices with `node scripts/third-party-notices.mjs` (`npm test` checks it).

Licensed under [MIT](LICENSE) (the models, the kit sounds and the libraries follow their own licenses; see [Credits and rights](#credits-and-rights)).
