# Ours vs Tilawa: 2026-12-20

Same real recitations (EveryAyah: Alafasy, Minshawi, Sudais), fed as one take each, ending in 6 s of quiet.
"Wrong places" are any moment an engine said the reciter was at an ayah that was not recited, or before it began.
"Typical delay" is the median time from an ayah starting to the engine placing the reciter there.
Speed was measured on this Mac, not a phone. Tilawa runs on 1 thread; ours on 4.

## Summary (each engine finding the surah itself)

| Engine | Runs | Ayahs found | Wrong places | Typical delay | Wrong hints |
|---|---|---|---|---|---|
| Tilawa lite | 22 | 117/138 (85%) | 0 | 0.4 s | n/a |
| Tilawa full | 22 | 117/138 (85%) | 1 | 0.4 s | n/a |
| Ours | 22 | 99/138 (72%) | 4 | 2.5 s | 0 |
| Ours + Tilawa (trial) | 22 | 105/138 (76%) | 0 | 1.5 s | 0 |
| Ours, with a surah chosen (not comparable: Tilawa had no choice) | 8 | 60/72 (83%) | 5 | 2.5 s | 0 |
| Ours + Tilawa (trial), with a surah chosen | 8 | 52/72 (72%) | 0 | 1.8 s | 0 |

## Tilawa lite

| Recording | Ayahs found | Wrong places | Typical delay | Hints | Speed | Notes |
|---|---|---|---|---|---|---|
| Alafasy-full | 7/9 (missed 1:1, 1:2) | - | 0.1 s | - | 6.4% of real time | states: ambiguous, locked · no mistakes flagged |
| Alafasy-full-noisy | 7/9 (missed 1:1, 1:2) | - | 0.1 s | - | 5.8% of real time | states: ambiguous, locked · no mistakes flagged |
| Alafasy-naml | 1/1 | - | 2.8 s | - | 5.5% of real time | states: ambiguous, locked · no mistakes flagged |
| Alafasy-hashr | 1/2 (missed 59:1) | - | 0.8 s | - | 7.1% of real time | states: ambiguous, locked · no mistakes flagged |
| Alafasy-ikhlas | 4/4 | - | 0.1 s | - | 5.4% of real time | states: ambiguous, locked · no mistakes flagged |
| Alafasy-yasin | 4/5 (missed 36:1) | - | 0.1 s | - | 5.3% of real time | states: ambiguous, locked · no mistakes flagged |
| Alafasy-rahman | 15/16 (missed 55:1) | - | 0.0 s | - | 5.6% of real time | states: ambiguous, locked · no mistakes flagged |
| Minshawi-full | 7/9 (missed 1:1, 1:2) | - | 0.9 s | - | 5.6% of real time | states: ambiguous, locked · no mistakes flagged |
| Minshawi-full-noisy | 7/9 (missed 1:1, 1:2) | - | 0.9 s | - | 6.2% of real time | states: ambiguous, locked · no mistakes flagged |
| Minshawi-naml | 1/1 | - | 3.0 s | - | 5.2% of real time | states: ambiguous, locked · no mistakes flagged |
| Minshawi-hashr | 1/2 (missed 59:1) | - | 0.5 s | - | 6.3% of real time | states: ambiguous, locked · no mistakes flagged |
| Minshawi-ikhlas | 4/4 | - | 0.4 s | - | 5.2% of real time | states: ambiguous, locked · no mistakes flagged |
| Minshawi-yasin | 4/5 (missed 36:1) | - | 0.4 s | - | 5.1% of real time | states: ambiguous, locked · no mistakes flagged |
| Minshawi-rahman | 15/16 (missed 55:1) | - | 0.4 s | - | 5.8% of real time | states: ambiguous, locked · no mistakes flagged |
| Sudais-full | 7/9 (missed 1:1, 1:2) | - | 0.1 s | - | 6.0% of real time | states: ambiguous, locked · no mistakes flagged |
| Sudais-full-noisy | 7/9 (missed 1:1, 1:2) | - | 0.1 s | - | 6.2% of real time | states: ambiguous, locked · no mistakes flagged |
| Sudais-naml | 1/1 | - | 2.9 s | - | 5.1% of real time | states: ambiguous, locked · no mistakes flagged |
| Sudais-hashr | 1/2 (missed 59:1) | - | 1.4 s | - | 6.9% of real time | states: ambiguous, locked · no mistakes flagged |
| Sudais-ikhlas | 4/4 | - | 0.2 s | - | 5.3% of real time | states: ambiguous, locked · no mistakes flagged |
| Sudais-yasin | 4/5 (missed 36:1) | - | 0.3 s | - | 5.2% of real time | states: ambiguous, locked · no mistakes flagged |
| Sudais-rahman | 15/16 (missed 55:1) | - | 0.1 s | - | 6.0% of real time | states: ambiguous, locked · no mistakes flagged |
| quiet-room | 0/0 | - | - | - | 4.4% of real time | states:  · no mistakes flagged |

## Tilawa full

| Recording | Ayahs found | Wrong places | Typical delay | Hints | Speed | Notes |
|---|---|---|---|---|---|---|
| Alafasy-full | 7/9 (missed 1:1, 1:2) | - | 0.1 s | - | 7.6% of real time | states: ambiguous, locked · no mistakes flagged |
| Alafasy-full-noisy | 7/9 (missed 1:1, 1:2) | - | 0.1 s | - | 7.3% of real time | states: ambiguous, locked · no mistakes flagged |
| Alafasy-naml | 1/1 | - | 2.8 s | - | 6.7% of real time | states: ambiguous, locked · no mistakes flagged |
| Alafasy-hashr | 1/2 (missed 59:1) | - | 0.8 s | - | 8.1% of real time | states: ambiguous, locked · no mistakes flagged |
| Alafasy-ikhlas | 4/4 | - | 0.1 s | - | 6.8% of real time | states: ambiguous, locked · no mistakes flagged |
| Alafasy-yasin | 4/5 (missed 36:1) | - | 0.1 s | - | 6.5% of real time | states: ambiguous, locked · no mistakes flagged |
| Alafasy-rahman | 15/16 (missed 55:1) | 55:6@31.2s (before it began at 32.0s) | 0.1 s | - | 7.3% of real time | states: ambiguous, locked · no mistakes flagged |
| Minshawi-full | 7/9 (missed 1:1, 1:2) | - | 0.9 s | - | 7.4% of real time | states: ambiguous, locked · no mistakes flagged |
| Minshawi-full-noisy | 7/9 (missed 1:1, 1:2) | - | 0.9 s | - | 7.4% of real time | states: ambiguous, locked · no mistakes flagged |
| Minshawi-naml | 1/1 | - | 3.0 s | - | 6.8% of real time | states: ambiguous, locked · no mistakes flagged |
| Minshawi-hashr | 1/2 (missed 59:1) | - | 0.5 s | - | 7.9% of real time | states: ambiguous, locked · no mistakes flagged |
| Minshawi-ikhlas | 4/4 | - | 0.4 s | - | 6.8% of real time | states: ambiguous, locked · no mistakes flagged |
| Minshawi-yasin | 4/5 (missed 36:1) | - | 0.4 s | - | 6.7% of real time | states: ambiguous, locked · no mistakes flagged |
| Minshawi-rahman | 15/16 (missed 55:1) | - | 0.4 s | - | 7.5% of real time | states: ambiguous, locked · no mistakes flagged |
| Sudais-full | 7/9 (missed 1:1, 1:2) | - | 0.1 s | - | 7.7% of real time | states: ambiguous, locked · no mistakes flagged |
| Sudais-full-noisy | 7/9 (missed 1:1, 1:2) | - | 0.1 s | - | 7.5% of real time | states: ambiguous, locked · no mistakes flagged |
| Sudais-naml | 1/1 | - | 2.9 s | - | 6.8% of real time | states: ambiguous, locked · no mistakes flagged |
| Sudais-hashr | 1/2 (missed 59:1) | - | 1.4 s | - | 8.3% of real time | states: ambiguous, locked · no mistakes flagged |
| Sudais-ikhlas | 4/4 | - | 0.2 s | - | 6.9% of real time | states: ambiguous, locked · no mistakes flagged |
| Sudais-yasin | 4/5 (missed 36:1) | - | 0.3 s | - | 6.7% of real time | states: ambiguous, locked · no mistakes flagged |
| Sudais-rahman | 15/16 (missed 55:1) | - | 0.1 s | - | 7.7% of real time | states: ambiguous, locked · no mistakes flagged |
| quiet-room | 0/0 | - | - | - | 6.1% of real time | states:  · no mistakes flagged |

## Ours

| Recording | Ayahs found | Wrong places | Typical delay | Hints | Speed | Notes |
|---|---|---|---|---|---|---|
| Alafasy-full | 8/9 (missed 1:1) | - | 2.8 s | 67:3@78.8s after 67:2 ended: right: the next ayah<br>67:4@82.2s after 67:2 ended: right (silence went on, so the next) | 345 ms per 8 s window (median of 52) | night saved as surah 67 · Mac load 6.1 |
| Alafasy-full (chose 27) | 8/9 (missed 1:1) | - | 3.0 s | 67:3@78.8s after 67:2 ended: right: the next ayah<br>67:4@82.2s after 67:2 ended: right (silence went on, so the next) | 298 ms per 8 s window (median of 59) | night saved as surah 67 · Mac load 6.1 |
| Alafasy-full (chose 67) | 7/9 (missed 1:1, 1:4) | 1:3@10.2s (before it began at 11.6s)<br>1:5@18.3s (before it began at 20.7s) | 1.4 s | 67:3@79.1s after 67:2 ended: right: the next ayah<br>67:4@82.4s after 67:2 ended: right (silence went on, so the next) | 285 ms per 8 s window (median of 67) | night saved as surah 67 · Mac load 4.3 |
| Alafasy-full (chose 41) | 8/9 (missed 1:1) | - | 2.2 s | 67:3@78.8s after 67:2 ended: right: the next ayah<br>67:4@82.1s after 67:2 ended: right (silence went on, so the next) | 282 ms per 8 s window (median of 66) | night saved as surah 67 · Mac load 4.3 |
| Alafasy-full (chose 1) | 8/9 (missed 1:1) | 1:3@10.8s (before it began at 11.6s)<br>1:5@18.9s (before it began at 20.7s) | 1.4 s | 67:3@79.2s after 67:2 ended: right: the next ayah<br>67:4@82.5s after 67:2 ended: right (silence went on, so the next) | 293 ms per 8 s window (median of 65) | night saved as surah 1 · Mac load 4.2 |
| Alafasy-full-noisy | 7/9 (missed 1:1, 1:4) | 1:5@18.5s (before it began at 20.7s) | 1.5 s | 67:3@78.9s after 67:2 ended: right: the next ayah<br>67:4@82.2s after 67:2 ended: right (silence went on, so the next) | 290 ms per 8 s window (median of 66) | night saved as surah 67 · Mac load 4.2 |
| Alafasy-naml | 1/1 | - | 15.0 s | 27:60@17.6s after 27:59 ended: right: the next ayah<br>27:61@21.3s after 27:59 ended: right (silence went on, so the next) | 276 ms per 8 s window (median of 6) | night saved as surah 27 · Mac load 3.5 |
| Alafasy-ikhlas | 4/4 | - | 2.5 s | - | 298 ms per 8 s window (median of 12) | night saved as surah 112 · Mac load 3.7 |
| Alafasy-hashr | 1/2 (missed 59:1) | - | 9.5 s | 59:3@62.3s after 59:2 ended: right: the next ayah<br>59:4@65.7s after 59:2 ended: right (silence went on, so the next) | 303 ms per 8 s window (median of 48) | night saved as surah 59 · Mac load 3.6 |
| Alafasy-yasin | 0/5 (missed 36:1, 36:2, 36:3, 36:4, 36:5) | 41:2@12.9s (not recited) | - | - | 414 ms per 8 s window (median of 15) | night saved as surah 41 · Mac load 4.0 |
| Minshawi-full | 4/9 (missed 1:1, 1:5, 1:6, 1:7, 67:1) | - | 9.0 s | 67:3@74.9s after 67:2 ended: right: the next ayah<br>67:4@78.7s after 67:2 ended: right (silence went on, so the next) | 439 ms per 8 s window (median of 15) | night saved as surah 67 · Mac load 34.7 |
| Alafasy-rahman | 5/16 (missed 55:1, 55:2, 55:8, 55:9, 55:10, 55:11, 55:12, 55:13, 55:14, 55:15, 55:16) | - | 2.9 s | - | 381 ms per 8 s window (median of 47) | night saved as surah 55 · Mac load 75.6 |
| Minshawi-full (chose 27) | 4/9 (missed 1:1, 1:4, 1:5, 1:6, 1:7) | - | 7.7 s | 67:3@74.8s after 67:2 ended: right: the next ayah | 247 ms per 8 s window (median of 17) | night saved as surah 67 · Mac load 76.8 |
| Minshawi-full (chose 67) | 8/9 (missed 1:1) | - | 2.6 s | 67:3@75.0s after 67:2 ended: right: the next ayah | 219 ms per 8 s window (median of 75) | night saved as surah 67 · Mac load 42.2 |
| Minshawi-full (chose 41) | 8/9 (missed 1:1) | - | 2.5 s | 67:3@74.9s after 67:2 ended: right: the next ayah | 218 ms per 8 s window (median of 78) | night saved as surah 67 · Mac load 28.5 |
| Minshawi-full (chose 1) | 9/9 | 67:3@70.3s (not recited) | 2.4 s | 67:3@74.7s after 67:2 ended: right: the next ayah | 213 ms per 8 s window (median of 82) | night saved as surah 1 · Mac load 15.4 |
| Minshawi-naml | 0/1 (missed 27:59) | - | - | - | 207 ms per 8 s window (median of 5) | night saved as surah 0 · Mac load 11.2 |
| Minshawi-full-noisy | 8/9 (missed 1:1) | - | 2.5 s | 67:3@74.1s after 67:2 ended: right: the next ayah<br>67:4@77.4s after 67:2 ended: right (silence went on, so the next) | 207 ms per 8 s window (median of 78) | night saved as surah 67 · Mac load 10.4 |
| Minshawi-ikhlas | 4/4 | - | 2.3 s | - | 186 ms per 8 s window (median of 15) | night saved as surah 112 · Mac load 8.3 |
| Minshawi-yasin | 4/5 (missed 36:1) | - | 3.0 s | 36:6@27.5s after 36:5 ended: right: the next ayah | 201 ms per 8 s window (median of 23) | night saved as surah 36 · Mac load 7.1 |
| Minshawi-hashr | 1/2 (missed 59:1) | - | 6.7 s | 59:3@66.2s after 59:2 ended: right: the next ayah | 207 ms per 8 s window (median of 66) | night saved as surah 59 · Mac load 6.5 |
| Sudais-full | 8/9 (missed 1:1) | - | 1.8 s | 67:3@60.4s after 67:2 ended: right: the next ayah<br>67:4@63.8s after 67:2 ended: right (silence went on, so the next) | 209 ms per 8 s window (median of 63) | night saved as surah 67 · Mac load 5.1 |
| Minshawi-rahman | 15/16 (missed 55:1) | - | 1.7 s | 55:17@93.7s after 55:16 ended: right: the next ayah | 206 ms per 8 s window (median of 102) | night saved as surah 55 · Mac load 3.8 |
| Sudais-naml | 1/1 | - | 14.1 s | - | 209 ms per 8 s window (median of 7) | night saved as surah 27 · Mac load 4.7 |
| Sudais-full-noisy | 8/9 (missed 1:1) | - | 1.9 s | 67:3@60.5s after 67:2 ended: right: the next ayah<br>67:4@63.9s after 67:2 ended: right (silence went on, so the next) | 212 ms per 8 s window (median of 60) | night saved as surah 67 · Mac load 6.0 |
| Sudais-ikhlas | 4/4 | - | 1.9 s | - | 185 ms per 8 s window (median of 12) | night saved as surah 112 · Mac load 6.6 |
| Sudais-hashr | 1/2 (missed 59:1) | - | 8.7 s | 59:3@54.9s after 59:2 ended: right: the next ayah | 207 ms per 8 s window (median of 55) | night saved as surah 59 · Mac load 6.8 |
| Sudais-yasin | 3/5 (missed 36:1, 36:3) | - | 2.3 s | 36:6@24.2s after 36:5 ended: right: the next ayah | 204 ms per 8 s window (median of 20) | night saved as surah 36 · Mac load 6.1 |
| quiet-room | 0/0 | - | - | - | 0 ms per 8 s window (median of 0) | night saved as surah 0 · Mac load 4.0 |
| Sudais-rahman | 12/16 (missed 55:1, 55:2, 55:3, 55:4) | 1:3@8.5s (not recited)<br>1:4@9.8s (not recited) | 2.0 s | 55:17@77.6s after 55:16 ended: right: the next ayah<br>55:18@80.9s after 55:16 ended: right (silence went on, so the next) | 205 ms per 8 s window (median of 82) | night saved as surah 55 · Mac load 3.1 |

## Ours + Tilawa (trial)

| Recording | Ayahs found | Wrong places | Typical delay | Hints | Speed | Notes |
|---|---|---|---|---|---|---|
| Alafasy-full | 7/9 (missed 1:1, 1:2) | - | 1.5 s | 67:3@78.8s after 67:2 ended: right: the next ayah<br>67:4@82.2s after 67:2 ended: right (silence went on, so the next) | streams (Tilawa lite) | night saved as surah 67 · Mac load 2.0 |
| Alafasy-full (chose 27) | 7/9 (missed 1:1, 1:2) | - | 1.5 s | 67:3@78.9s after 67:2 ended: right: the next ayah<br>67:4@82.2s after 67:2 ended: right (silence went on, so the next) | streams (Tilawa lite) | night saved as surah 67 · Mac load 2.2 |
| Alafasy-full (chose 67) | 7/9 (missed 1:1, 1:2) | - | 1.5 s | 67:3@78.9s after 67:2 ended: right: the next ayah<br>67:4@82.3s after 67:2 ended: right (silence went on, so the next) | streams (Tilawa lite) | night saved as surah 67 · Mac load 2.6 |
| Alafasy-full (chose 41) | 7/9 (missed 1:1, 1:2) | - | 1.4 s | 67:3@78.9s after 67:2 ended: right: the next ayah<br>67:4@82.2s after 67:2 ended: right (silence went on, so the next) | streams (Tilawa lite) | night saved as surah 67 · Mac load 2.5 |
| Alafasy-full (chose 1) | 7/9 (missed 1:1, 1:2) | - | 1.5 s | 67:3@78.8s after 67:2 ended: right: the next ayah<br>67:4@82.1s after 67:2 ended: right (silence went on, so the next) | streams (Tilawa lite) | night saved as surah 1 · Mac load 1.9 |
| Alafasy-naml | 1/1 | - | 8.8 s | 27:60@17.7s after 27:59 ended: right: the next ayah<br>27:61@21.0s after 27:59 ended: right (silence went on, so the next) | streams (Tilawa lite) | night saved as surah 27 · Mac load 2.3 |
| Alafasy-full-noisy | 6/9 (missed 1:1, 1:2, 1:3) | - | 1.6 s | 67:3@78.8s after 67:2 ended: right: the next ayah<br>67:4@82.2s after 67:2 ended: right (silence went on, so the next) | streams (Tilawa lite) | night saved as surah 67 · Mac load 2.3 |
| Alafasy-ikhlas | 3/4 (missed 112:1) | - | 0.6 s | - | streams (Tilawa lite) | night saved as surah 112 · Mac load 2.2 |
| Alafasy-hashr | 1/2 (missed 59:1) | - | 3.0 s | 59:3@62.3s after 59:2 ended: right: the next ayah<br>59:4@65.7s after 59:2 ended: right (silence went on, so the next) | streams (Tilawa lite) | night saved as surah 59 · Mac load 2.6 |
| Alafasy-yasin | 4/5 (missed 36:1) | - | 1.8 s | 36:6@33.6s in a pause inside 36:5: right: the next ayah<br>36:7@36.9s after 36:5 ended: right (silence went on, so the next) | streams (Tilawa lite) | night saved as surah 36 · Mac load 2.5 |
| Minshawi-full | 6/9 (missed 1:1, 1:2, 1:3) | - | 2.0 s | 67:3@74.5s after 67:2 ended: right: the next ayah | streams (Tilawa lite) | night saved as surah 67 · Mac load 3.0 |
| Alafasy-rahman | 14/16 (missed 55:1, 55:2) | - | 1.6 s | 55:17@123.9s after 55:16 ended: right: the next ayah<br>55:18@127.2s after 55:16 ended: right (silence went on, so the next) | streams (Tilawa lite) | night saved as surah 55 · Mac load 3.0 |
| Minshawi-full (chose 27) | 6/9 (missed 1:1, 1:2, 1:3) | - | 1.8 s | 67:3@74.5s after 67:2 ended: right: the next ayah | streams (Tilawa lite) | night saved as surah 67 · Mac load 2.6 |
| Minshawi-full (chose 67) | 6/9 (missed 1:1, 1:2, 1:3) | - | 1.8 s | 67:3@74.5s after 67:2 ended: right: the next ayah | streams (Tilawa lite) | night saved as surah 67 · Mac load 2.4 |
| Minshawi-full (chose 41) | 6/9 (missed 1:1, 1:2, 1:3) | - | 1.8 s | 67:3@74.5s after 67:2 ended: right: the next ayah | streams (Tilawa lite) | night saved as surah 67 · Mac load 2.8 |
| Minshawi-full (chose 1) | 6/9 (missed 1:1, 1:2, 1:3) | - | 1.9 s | 67:3@74.5s after 67:2 ended: right: the next ayah | streams (Tilawa lite) | night saved as surah 1 · Mac load 2.9 |
| Minshawi-naml | 1/1 | - | 8.7 s | 27:60@15.8s after 27:59 ended: right: the next ayah<br>27:61@19.1s after 27:59 ended: right (silence went on, so the next) | streams (Tilawa lite) | night saved as surah 27 · Mac load 2.8 |
| Minshawi-full-noisy | 6/9 (missed 1:1, 1:2, 1:3) | - | 1.8 s | 67:3@74.2s after 67:2 ended: right: the next ayah<br>67:4@77.5s after 67:2 ended: right (silence went on, so the next) | streams (Tilawa lite) | night saved as surah 67 · Mac load 2.8 |
| Minshawi-ikhlas | 3/4 (missed 112:1) | - | 0.7 s | - | streams (Tilawa lite) | night saved as surah 112 · Mac load 2.3 |
| Minshawi-hashr | 1/2 (missed 59:1) | - | 1.2 s | 59:3@65.7s after 59:2 ended: right: the next ayah | streams (Tilawa lite) | night saved as surah 59 · Mac load 2.2 |
| Minshawi-yasin | 4/5 (missed 36:1) | - | 0.9 s | 36:6@28.8s after 36:5 ended: right: the next ayah | streams (Tilawa lite) | night saved as surah 36 · Mac load 2.4 |
| Sudais-full | 6/9 (missed 1:1, 1:2, 1:3) | - | 0.6 s | 67:3@60.4s after 67:2 ended: right: the next ayah<br>67:4@63.7s after 67:2 ended: right (silence went on, so the next) | streams (Tilawa lite) | night saved as surah 67 · Mac load 2.4 |
| Minshawi-rahman | 14/16 (missed 55:1, 55:2) | - | 1.1 s | 55:17@93.6s after 55:16 ended: right: the next ayah | streams (Tilawa lite) | night saved as surah 55 · Mac load 2.5 |
| Sudais-naml | 1/1 | - | 8.5 s | 27:60@17.8s in a pause inside 27:59: right: the next ayah<br>27:61@21.1s after 27:59 ended: right (silence went on, so the next) | streams (Tilawa lite) | night saved as surah 27 · Mac load 3.3 |
| Sudais-full-noisy | 6/9 (missed 1:1, 1:2, 1:3) | - | 0.7 s | 67:3@60.7s after 67:2 ended: right: the next ayah | streams (Tilawa lite) | night saved as surah 67 · Mac load 3.0 |
| Sudais-ikhlas | 3/4 (missed 112:1) | - | 0.6 s | - | streams (Tilawa lite) | night saved as surah 112 · Mac load 2.5 |
| Sudais-hashr | 1/2 (missed 59:1) | - | 3.7 s | 59:3@54.8s after 59:2 ended: right: the next ayah | streams (Tilawa lite) | night saved as surah 59 · Mac load 4.0 |
| Sudais-yasin | 3/5 (missed 36:1, 36:2) | - | 0.6 s | 36:6@24.3s after 36:5 ended: right: the next ayah | streams (Tilawa lite) | night saved as surah 36 · Mac load 3.7 |
| quiet-room | 0/0 | - | - | - | streams (Tilawa lite) | night saved as surah 0 · Mac load 3.0 |
| Sudais-rahman | 14/16 (missed 55:1, 55:2) | - | 0.6 s | 55:17@77.6s after 55:16 ended: right: the next ayah<br>55:18@80.9s after 55:16 ended: right (silence went on, so the next) | streams (Tilawa lite) | night saved as surah 55 · Mac load 2.2 |
