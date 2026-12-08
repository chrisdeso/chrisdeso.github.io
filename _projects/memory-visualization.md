---
title: Memory Visualization
href: https://chrisdeso.com/Memory-Visualization/
summary: A browser tool that draws a C program's memory as it runs, with its stack frames, heap allocations and the pointers between them.
pitch: A browser tool that draws a C program's memory as it runs, with its stack frames, heap allocations and the pointers between them.
detail: TypeScript · D3.js · interpreter for a subset of C
status: shipped
featured: true
order: 4
stack: [TypeScript, D3.js]
links:
  demo: https://chrisdeso.com/Memory-Visualization/
  code: https://github.com/chrisdeso/Memory-Visualization
---
A TypeScript interpreter runs a subset of C one step at a time, and D3.js redraws the
stack and heap after every step so you can watch pointers being created and freed.
