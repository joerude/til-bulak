# Тил Булак (Til Bulak)

A quiet, offline-first local web app for practicing Kyrgyz — built for native and heritage speakers, with both **Russian (RU)** and **English (EN)** references.

Zero external dependencies. Runs locally on Node.js and stores all progress, spaced-repetition intervals, custom vocabulary, and journal entries in a local JSON file (`data/user-state.json`).

## Features

- **Бүгүн (Today):** Word of the Day, Proverb of the Day, and a focused index of your practice areas and vocabulary collections.
- **Сөздүк (Spaced Repetition Flashcards):** 122 curated cards across 8 collections — *Таза кыргызча* (pure Kyrgyz alternatives to everyday loanwords), *Фразеологизмдер* (idioms), *Макал-лакаптар* (proverbs), *Тууганчылык жана салт* (kinship & traditions), *Жаратылыш жана мекен* (nature), *Сүйлөө маданияты* (polite nuance & blessings), *Сезим жана мүнөз* (emotions & character), and *Этиштер жана аракет* (verbs). Includes SM-2 scheduling, typing check mode, keyboard shortcuts (`Space`, `1–4`), and adding your own custom words.
- **Жөндөмө (Grammar & Case Trainer):** 30 interactive drills covering all 6 Kyrgyz grammatical cases (*Атооч, Илик, Барыш, Табыш, Жатыш, Чыгыш*), vowel harmony (*үндөштүк мыйзамы*), consonant assimilation, possessive+case combinations, and verb forms — with a built-in 6-case reference table.
- **Окуу (Reading & Cloze):** 7 authentic Kyrgyz passages (*Жайлоодогу таң*, *Эне тил — улуттун жүрөгү*, *Бишкектин алтын күзү*, *Комуз күүсүнүн сыры*, *Ысык-Көлдүн кечи*, *Айылдагы ашар*, *Айтматовдун дүйнөсү*) with clickable RU/EN glosses (save any word straight to your deck), comprehension questions, and a fill-in-the-blank (Cloze) toggle.
- **Жазуу (Writing & Voice Practice):** 12 daily prompts with clickable vocabulary hints, `RU | RU·EN | EN` reference toggle, quick `ө / ү / ң` buttons, `o' → ө`, `u' → ү`, `n' → ң` shortcuts, optional Latin → Cyrillic auto-transliteration, an on-screen Kyrgyz Cyrillic keyboard, and local browser voice recording playback.

## Android App (APK)

Download the latest signed, offline Android APK directly from **[GitHub Releases](https://github.com/joerude/til-bulak/releases/latest)** (`til-bulak.apk`):

- Works **100% offline** (bundles all 122 flashcards, 30 grammar drills, 7 readings, and 12 writing prompts inside the APK).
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
│   ├── styles.css               # Print-inspired design system
│   ├── app.js                   # Views, SRS flow, grammar drills, reading & writing tools
│   ├── data/
│   │   ├── kyrgyz-content.js    # Core dataset (decks, flashcards, grammar, readings, prompts)
│   │   └── kyrgyz-extra.js      # Extended collections, drills, passages & prompts
│   └── js/
│       ├── store.js             # Local API + localStorage sync & SM-2 scheduler
│       └── kyrgyz-input.js      # Kyrgyz keyboard layout & Latin-to-Cyrillic helpers
└── data/                        # Created automatically at runtime (gitignored)
```

## License

MIT
