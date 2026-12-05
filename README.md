# Тил Булак (Til Bulak)

A quiet, offline-first local web and Android app for practicing Kyrgyz — built for native and heritage speakers, with both **Russian (RU)** and **English (EN)** references, styled with the **Hallmark Vellum** editorial design system (warm parchment paper, umber ink, printer's rules, and ultramarine accent).

Zero external dependencies. Runs locally on Node.js and stores all progress, spaced-repetition intervals, custom vocabulary, and journal entries in a local JSON file (`data/user-state.json`).

## Features

- **3-Path Entry & Adaptive Interface (RU / KY+RU / KY):** Choose your path on first launch — *Начинаю с нуля (знаю только русский)* (full Russian interface + 8-step daily plan), *Понимаю, но путаюсь (Практик)* (bilingual KY+RU interface + calque-free focus), or *Эркин сүйлөйм (Носитель)* (pure Kyrgyz interface + 2019 orthography & epic vocabulary). Switch paths or UI language anytime.
- **Behavioral Progress & Булак Reward System:** Persistent daily progress bar across all views, 7 Kyrgyz water-journey mastery ranks (*Тамчы → Булак → Арык → Дарыя → Көл → Ашуу → Чечен*), 7-day habit rhythm chart with gentle 1-day rest shield, 8 concrete milestones, and a tailored 3-step Daily Plan.
- **Offline-First Accounts & Cloud Sync:** Start immediately as a guest with zero login wall. Sign in with Email & Password inside **Прогресс и настройки** to sync progress across iOS PWA, Android APK, and Desktop via [Supabase](supabase/schema.sql) (or local `scrypt` accounts when running `npm start`) with lossless state merging.
- **Бүгүн / Сегодня:** Word of the Day, Proverb of the Day, focused 3-step Daily Plan, and JSON backup/restore.
- **Сөздүк (408 cards, 17 collections + Pocket Dictionary + 139 Таза сөз replacements):** Curated decks including *Калка → Таза сөз*, *Кыргызча ай аттары* (12 traditional Kyrgyz months), *Жаныбарлар жана балыктар* (fauna, Issyk-Kul fish & animal young), *Чаташтырба! Сөз тактыгы* (confusable minimal pairs & 2019 orthography), *Ашкана жана дасторкон*, *Үй-тиричилик жана шаар*, *Иш, билим жана технология*, *Байламта жана убакыт*, *Эпос жана нарк*, *Таза кыргызча*, *Фразеологизмдер* (36), *Макал-лакаптар* (36), *Тууганчылык жана салт*, *Жаратылыш жана мекен*, *Сүйлөө маданияты* (22), *Сезим жана мүнөз*, and *Этиштер жана аракет*. Includes SM-2 flashcards, live **RU / EN / KY pocket dictionary search**, and a rapid-fire **Таза сөз** loanword replacement quiz (139 pairs).
- **Жөндөмө (110 drills + Interactive Declension Lab):** Drills covering all 6 Kyrgyz cases, consonant voicing in possessives, postpositions, discourse connectors, comparatives, verbs, plus **Туура жаз** (24 orthography drills verified against the 2019 Kyrgyz Orthographic Dictionary) and **Калькасыз тил** (16 calque-free speech drills inspired by `@tilimpoz`) — plus a live **Жөндөмө курагыч** that declines any Kyrgyz noun across all 6 cases, plural, and possessive forms.
- **Окуу (18 authentic readings):** Clickable RU/EN glosses (save straight to your deck), comprehension questions, and interactive fill-in-the-blank (Cloze) mode — including readings on the 12 traditional Kyrgyz months, word etymology, and calque-free Kyrgyz speech.
- **Жазуу (36 prompts):** Daily writing prompts with clickable vocabulary hints, `RU | RU·EN | EN` reference toggle, quick `ө / ү / ң` buttons, `o'/u'/n'` shortcuts, Latin → Cyrillic auto-transliteration, on-screen Kyrgyz keyboard, and voice recording playback.

## iPhone / iPad (iOS Offline PWA)

Open **[https://joerude.github.io/til-bulak/](https://joerude.github.io/til-bulak/)** in Safari on your iPhone or iPad, then tap **Share → Add to Home Screen**:

- Installs with the **Тил Булак** icon and opens full-screen without Safari browser chrome.
- Works **100% offline** via Service Worker (all 408 cards, 110 drills, 18 readings, and 36 writing prompts cached on-device).
- Saves all progress locally and auto-updates whenever you open it online.

## Android App (APK)

Download the latest signed, offline Android APK directly from **[GitHub Releases](https://github.com/joerude/til-bulak/releases/latest)** (`til-bulak.apk`):

- Works **100% offline** (bundles all 408 flashcards, 110 grammar & orthography drills, 18 readings, and 36 writing prompts inside the APK).
- Saves all spaced-repetition progress, custom words, and journal entries locally on your device.
- Supports Android Back navigation, system status bar styling, and native microphone permission for voice practice.

To build the APK locally (requires JDK 17 and Android SDK 34):

```bash
cd android
gradle assembleDebug
# Output: android/app/build/outputs/apk/debug/app-debug.apk
```

## Run Locally (Desktop / Web)

Requires Node.js 18+.

```bash
git clone https://github.com/joerude/til-bulak.git
cd til-bulak
npm start
```

Open **http://127.0.0.1:3456** in your browser.

To run on a custom port:

```bash
PORT=4000 npm start
```

## Project Structure

```text
til-bulak/
├── server.js                    # Zero-dependency Node HTTP server & JSON state persistence
├── public/
│   ├── index.html               # Editorial shell & top navigation
│   ├── tokens.css               # Hallmark Vellum OKLCH color, type & spacing tokens
│   ├── base.css                 # Hallmark Floor accessibility & typography defaults
│   ├── styles.css               # Vellum print-inspired editorial stylesheet
│   ├── app.js                   # Views, SRS flow, grammar drills, reading & writing tools
│   ├── data/
│   │   ├── kyrgyz-content.js    # Core dataset (decks, flashcards, grammar, readings, prompts)
│   │   ├── kyrgyz-extra.js      # Extended collections, drills, passages & prompts
│   │   ├── kyrgyz-rich.js       # Enriched collections, idioms, proverbs & drills
│   │   ├── kyrgyz-vault-cards.js    # Expanded vocabulary & loanword replacement vault
│   │   ├── kyrgyz-vault-practice.js # Extended grammar drills, readings & writing prompts
│   │   └── kyrgyz-tilimpoz.js       # Orthography, calque-free, calendar & fauna practice (@tilimpoz)
│   └── js/
│       ├── store.js             # Local API + localStorage sync & SM-2 scheduler
│       ├── kyrgyz-grammar.js    # Live 6-case + plural + possessive declension engine
│       └── kyrgyz-input.js      # Kyrgyz keyboard layout & Latin-to-Cyrillic helpers
├── android/                     # Offline Android APK wrapper (WebViewAssetLoader + Vellum theme)
└── data/                        # Created automatically at runtime (gitignored)
```

## License

MIT
