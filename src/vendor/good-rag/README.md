# Good Rag engine

Adapted from Jean Chen’s [good-rag 0.4.2](https://www.npmjs.com/package/good-rag/v/0.4.2), MIT. Keep the copyright and
hyphenation notices in LICENSE when updating. The source is the published `goodrag.js`.

- `solver.ts` ports the phrase penalties and `even()` dynamic program. It evaluates one grid edge, with 1.5 CSS px of
  safety, and penalizes short lines, abrupt spacing changes, hyphen ladders and single-word endings.
- `browser.ts` replaces canvas estimates with unwrapped DOM ranges. It applies the resulting lines in one write phase
  and keeps the original text nodes for cleanup. The observer in `../../rag.ts` controls when to run it.
- `hyphen.js` contains the upstream Liang algorithm and packed US English patterns. Load it only for hyphenation.
