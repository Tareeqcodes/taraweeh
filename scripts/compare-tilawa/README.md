# Ours vs Tilawa

A side-by-side test, not part of the app. It plays the same real recitations through:

- **ours**: the app's whole prayer engine (`TilawiRecognizer` + `PrayerController`), fed in real time as on a phone;
- **Tilawa** ([`@tilawa/core`](https://github.com/yazinsai/tilawa) 2.5.1, MIT): free recitation, `lite` (what phones would get) and `full`;
- **ours + Tilawa (the trial)**: the app's prayer engine with `TilawaRecognizer` listening instead of ours
  (`src/asr/TilawaRecognizer.ts`), exactly as the trial build runs it.

It has its own packages (`@tilawa/core`, `onnxruntime-node`), so the app's packages don't change.
Tilawa's usage reporting is off (`telemetry: false`, and `TILAWA_TELEMETRY=0`).

## Run it

```bash
cd scripts/compare-tilawa
npm install
npm run setup     # downloads the recitations and both models into .cache/ (about 300 MB)
npm run compare   # about 35 minutes (our two engines play in real time); writes results.md
ONLY=Alafasy-ikhlas,quiet-room npm run compare   # a quick check on two recordings
POOL=1 npm run compare                           # our engine one run at a time (fairer timing, slower)
ENGINES=trial npm run compare                    # only the trial; the others' last results are kept
```

Needs `curl`, `ffmpeg` and `ffprobe`.

## The recordings

EveryAyah recitations by Alafasy, Minshawi and Sudais, joined into one take each:

| Take | What it is |
|---|---|
| `full` | Basmala, Al-Fatiha, basmala, Al-Mulk 1-2: a rak'ah |
| `full-noisy` | The same through a phone-like band limit with pink noise (a fan in the room) |
| `naml` | An-Naml 27:59 alone, starting mid-surah |
| `hashr`, `ikhlas`, `yasin` | Basmala and the opening ayahs |
| `rahman` | Ar-Rahman 1-16, with the first two of its refrain (55:13, 55:16) |
| `quiet-room` | 30 s of a quiet room: nothing should be placed |

Each take ends with 6 s of quiet so our hint for the next ayah has its chance. Our engine also runs Alafasy and
Minshawi's `full` with Al-Naml, Al-Mulk, Fussilat and Al-Fatiha chosen: with the other takes, those are the original
18 runs.

## What is scored

- **Ayahs found**: ayahs the engine placed the reciter at, once they had begun.
- **Wrong places**: any moment the engine said the reciter was at an ayah that wasn't recited, or before it began.
  For the app this matters most: a wrong place is where a wrong hint comes from.
- **Typical delay**: median time from an ayah starting to the engine placing the reciter there.
- **Hints** (ours only): where each hint played and whether it was the next ayah.
- **Mistakes** (Tilawa only): memorisation mistakes flagged. These recitations are correct, so any is a false alarm.

Speed is measured on the Mac, not a phone, so it shows which engine does less work, not how either runs on a phone.
