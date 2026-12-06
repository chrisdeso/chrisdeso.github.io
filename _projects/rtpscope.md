---
title: rtpscope
href: /blog/2026/12/rtpscope/
summary: A browser video call that lowers its own picture quality when the connection gets worse, and says in plain words why the call looks bad.
pitch: A WebRTC video call built end to end that steps its own quality down as the network degrades, and explains whose fault each drop was.
detail: WebRTC · JavaScript · Python (aiohttp) · coturn · 720p / 480p / 360p ladder driven by getStats()
result: 27.3 vs 14.6 fps under a 500 kbit/s cap (our ladder vs fixed 720p)
status: active
year: 2026
course: CS 4372
featured: true
order: 1
stack: [WebRTC, RTP, Python, JavaScript]
links:
  writeup: /blog/2026/12/rtpscope/
  talk: /rtpscope/talk/
  code: https://github.com/chrisdeso/rtpscope
---
Each browser joins a room through a small aiohttp signaling server. Media goes peer
to peer over DTLS-SRTP, or through a coturn TURN relay when it can't. Once a second the
sender reads `getStats()` and picks one of three rungs: 720p at 1.2 Mbit/s, 480p at
600 kbit/s or 360p at 300 kbit/s. Each video tile has a stats panel that blames the
network, one of the computers, or a deliberate trade of sharpness for smoothness.

Under a 30-second 500 kbit/s cap the controller stepped down after 2 s; Chrome's
built-in adaptation took 8.5 s. Group project for CS 4372 Multimedia Systems with
Harrison Crabb and Caleb Webster. I wrote the controller.
