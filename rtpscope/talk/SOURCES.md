# rtpscope talk: sources

Each number on the talk page (`rtpscope/talk/index.html`) and the file it comes from. Paths are in the rtpscope repo (github.com/chrisdeso/rtpscope) unless marked "course folder". Files under `runs/` are the raw per-run CSVs on the laptop that made them (the folder is gitignored); `results/` holds the committed summaries. Runs were made at commit `d7b475f`; `adapt.js` is unchanged between that commit and the one the replay player copies. The replay's `decide()` reproduces the logged rung and reason on 126 of 126 ticks of `runs/final-bw-1/S2/S2.csv` (sender a).

| number | file |
|---|---|
| Ladder 720p/480p/360p, 1.2/0.6/0.3 Mb/s, scale 1/1.5/2; 0.9, 1.1, 5 %, 5 ticks, 40 ticks, 60 ms | `src/rtpscope/call/static/adapt.js` (LADDER, TUNING) |
| Room cap of 10 people (MAX_PEERS), TURN login 12 h, HMAC-SHA1; mic and camera start off unless the link has mic=on or cam=on | `src/rtpscope/call/server.py`, `src/rtpscope/call/static/call.js` (rtpscope commit `f6aefd9`) |
| Bits per pixel 0.043 to 0.049 | course folder `AUDIT_2026-12-01.md` section 2a |
| Title trace, replay data, 126/126 ticks match, 2211 -> 253 kbit/s, steps at 47.8 s and 48.5 s, climbs at 85, 96, 108 s | `runs/final-bw-1/S2/S2.csv`, `runs/final-bw-1/S2/faults.csv`; S0 fps from `runs/final-bw-1/S0/S0.csv` |
| Run length 125 s, fault 45 to 75 s; profiles tbf 500 kbit, delay 40 -> 240 ms, 40 ms with 30 ms jitter, 8 % loss | `scripts/run_eval.py` (PROFILES), `results/README.md` |
| Bandwidth fault fps 14.6/22.4/27.3/27.0, freezes 16/9/6/4, p95 latency 3543/3539/486/491 ms, PSNR-lite 38.5/36.3/28.3/28.4, ranges, step-down 2.0 vs 8.5 s, back to 720p 35.5 vs 48.5 s, before-fault 30 fps | `results/bw-n3.md` |
| Pre-fault PSNR 38.5 vs 36.0 dB, 540p baseline caveat | `results/bw-n3.md`; course folder `AUDIT_2026-12-01.md` section 3c item 6 |
| Delay, jitter, loss S2 vs S3 fps, freezes, step-down 0.6 s, RTCP loss 12.8 % and 13.8 % | `results/delay/summary.md`, `results/jitter/summary.md`, `results/loss/summary.md` |
| Testbed estimate 2247 -> 373 kbit/s, RTT 1 -> 330 ms, jitter buffer 37 -> 245 ms, 0/3, 1x1 matrix, scenario steps, 70 s length, drop definition | `results/testbed-delay-jitter/faults.md`, `src/rtpscope/testbed/netem.py` (SCENARIOS), `src/rtpscope/testbed/analyze.py`; chart from `runs/harrison/20261129-125307-delay-jitter/timeline.csv` and `network.csv` |
| Blame thresholds and cause order | `src/rtpscope/testbed/analyze.py` (THRESHOLDS, CAUSES) |
| Buffer rule: 10 s window, p95, 10 ms margin, 20 ms to 1 s, 1 %/s decay | `src/rtpscope/receiver/buffer.py`, `src/rtpscope/receiver/player.py` (PlayoutConfig) |
| Target 20 -> 141 ms, e2e 114/116 -> 214/222 ms (+100 ms at the median), 11 late frames, after 299 ms with a 47 ms target, audio target 69 -> 151 ms when the jitter stopped; A/V +3, +11, +14 ms, p95 21, 53, 58 ms | `results/rx-jitter/summary.md`; chart from `runs/final-rx-jitter/S2/rx.csv` |
| Loss 616/1196 ms, target 442 ms, 58 late, 12.3 s concealed, after 869 ms with a 20 ms target, A/V +1, p95 51 ms | `results/rx-loss/summary.md` |
| Cap 122/123 ms, A/V +11, p95 33 ms; REMB about 240 kb/s | `results/rx-bw/summary.md`, `results/README.md` |
| Browser A/V estimate -74, -108, -138, -70 ms, clean about -15 ms | `results/bw-n3.md` (A/V p50 column) |
| BT.1359 thresholds 45/125 ms detectable, 90/185 ms acceptable | course folder `AUDIT_2026-12-01.md` section 2b, G4 |
| Flash and beep: 1 kHz, 100 ms each second; barcode 42 data bits + CRC-8 | `src/rtpscope/call/static/pattern.js`, `src/rtpscope/receiver/pattern.py` |
| Kurose and Ross playout rule (mean + 4 x deviation); clean latency varied across days | course folder `AUDIT_2026-12-01.md` section 2b G5 and section 4 R6 |
| PSNR-lite 320x180, RGB, bar rows | `src/rtpscope/call/static/quality.js` |
| Course concepts per slide: RTP over UDP, UDP without reliability or congestion control, DASH, playout buffering and delay, congestion control (11/11); color and YCbCr 4:2:0 at 12 bits per pixel (Classes 5, 8); DCT and quantization (Classes 6, 7); motion compensation (Classes 8, 9); rate control with maxrate, PSNR and SSIM (Class 10); PSNR (Class 9); QoS (Class 1); Nyquist and McGurk effect (Class 13); perceptual audio coding (Classes 14, 15) | course folder `Lectures/2026-11-11-multimedia-class.pdf`, `Class01_MM.pdf` and `Class05_MM.pdf` to `Class15_MM.pdf`; final report section 2.3; `AUDIT_2026-12-01.md` section 2a |
| Raw RGB rate 663.6 Mb/s (1280 x 720 x 24 bits x 30 fps); raw 4:2:0 rate 331.8 Mb/s, about 276:1 at the 1.2 Mb/s top rung; compression 113:1 (S2, 180p, 27.3 fps, 167 kb/s) and 917:1 (S0, 720p, 14.6 fps, 176 kb/s) | computed from `results/bw-n3.md` (send kb/s, recv height, recv fps); final report section 3.2 |
| Who did what | git history of the branches; final report section 4 |
| Join link on the title and demo slides: `https://call.chrisdeso.com/?room=talk`, QR drawn offline with segno 1.6.6 (error correction M, 4-module quiet zone) | `src/rtpscope/call/static/call.js` (room and strategy parameters) |
