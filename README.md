# Тил Булак (Til Bulak)

A quiet, offline-first local web and Android app for practicing Kyrgyz — built for native and heritage speakers, with both **Russian (RU)** and **English (EN)** references, styled with the **Hallmark Vellum** editorial design system (warm parchment paper, umber ink, printer's rules, and ultramarine accent).

Zero external dependencies. Runs locally on Node.js and stores all progress, spaced-repetition intervals, custom vocabulary, and journal entries in a local JSON file (`data/user-state.json`).

## Features

- **Бүгүн (Today):** Word of the Day, Proverb of the Day, focused practice index, and one-click JSON backup/restore.
- **Сөздүк (332 cards, 14 collections + Pocket Dictionary + 87 Таза сөз replacements):** Curated decks including *Калка → Таза сөз*, *Ашкана жана дасторкон*, *Үй-тиричилик жана шаар*, *Иш, билим жана технология*, *Байламта жана убакыт*, *Эпос жана нарк*, *Таза кыргызча*, *Фразеологизмдер* (36), *Макал-лакаптар* (36), *Тууганчылык жана салт*, *Жаратылыш жана мекен*, *Сүйлөө маданияты* (22), *Сезим жана мүнөз*, and *Этиштер жана аракет*. Includes SM-2 flashcards, live **RU / EN / KY pocket dictionary search**, and a rapid-fire **Таза сөз** loanword replacement quiz (87 pairs).
- **Жөндөмө (70 drills + Interactive Declension Lab):** Drills covering all 6 Kyrgyz cases, consonant voicing in possessives, postpositions, discourse connectors (*анткени, ошондуктан, тескерисинче, демек, ошентсе да*), comparatives, passive/causative/obligation verbs — plus a live **Жөндөмө курагыч** that declines any Kyrgyz noun across all 6 cases, plural, and possessive forms using real vowel harmony and consonant assimilation.
- **Окуу (15 authentic readings):** Clickable RU/EN glosses (save straight to your deck), comprehension questions, and interactive fill-in-the-blank (Cloze) mode.
- **Жазуу (30 prompts):** Daily writing prompts with clickable vocabulary hints, `RU | RU·EN | EN` reference toggle, quick `ө / ү / ң` buttons, `o'/u'/n'` shortcuts, Latin → Cyrillic auto-transliteration, on-screen Kyrgyz keyboard, and voice recording playback.

## Android App (APK)

Download the latest signed, offline Android APK directly from **[GitHub Releases](https://github.com/joerude/til-bulak/releases/latest)** (`til-bulak.apk`):

- Works **100% offline** (bundles all 332 flashcards, 70 grammar drills, 15 readings, and 30 writing prompts inside the APK).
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
│   │   └── kyrgyz-vault-practice.js # Extended grammar drills, readings & writing prompts
│   └── js/
│       ├── store.js             # Local API + localStorage sync & SM-2 scheduler
│       ├── kyrgyz-grammar.js    # Live 6-case + plural + possessive declension engine
│       └── kyrgyz-input.js      # Kyrgyz keyboard layout & Latin-to-Cyrillic helpers
├── android/                     # Offline Android APK wrapper (WebViewAssetLoader + Vellum theme)
└── data/                        # Created automatically at runtime (gitignored)
```

## License

MIT
