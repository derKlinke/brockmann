# Brockmann

Brockmann sets type, columns and space from a base size and a ratio. The default is the [klinke.studio specimen](https://klinke.studio/fun/typo). Move the two sliders there to see how the page changes.

## Install

Use the **built tarball** from [Releases](https://github.com/derKlinke/brockmann/releases). The repository root is a private build manifest and points at TypeScript sources. Use Node 22.18+ and an ESM bundler. The React components require React 19.

```sh
npm install react@19 react-dom@19 https://github.com/derKlinke/brockmann/releases/download/v2.0.1/derklinke-brockmann-2.0.1.tgz
```

Import the stylesheet once in the application layout. It includes the generated preset, typography and grid. No Tailwind, global reset, external stylesheet or font download is required.

```tsx
import "@derklinke/brockmann/styles.css";
import { Grid, TypoRoot, TypoH1, TypoBody, MediumSpace } from "@derklinke/brockmann";

export function Story() {
    return (
        <TypoRoot as="article" data-brockmann-rhythm="">
            <Grid>
                <Grid.Item columnSpan={{ base: "full", md: 3 }}>
                    <TypoH1>Sunday walks</TypoH1>
                    <TypoBody>At the bridge, turn left and follow the river.</TypoBody>
                </Grid.Item>
                <MediumSpace />
                <Grid.Item columnSpan="full">
                    <TypoBody>There are two paths back to the station.</TypoBody>
                </Grid.Item>
            </Grid>
        </TypoRoot>
    );
}
```

CSS supplies the first layout. Mount the browser module for measured baselines, image fitting and paragraph composition. See [the complete example](https://github.com/derKlinke/brockmann/blob/v2.0.1/examples/article.tsx) and [a brand stylesheet](https://github.com/derKlinke/brockmann/blob/v2.0.1/examples/brand.css).

## Browser integration

For a static document, run this once in a deferred module after the markup has been parsed.

```js
import { typeset, ensureGridDebug } from "@derklinke/brockmann/browser";

const dispose = typeset();
const guides = ensureGridDebug();
guides?.setEnabled(true);
```

Guides are optional. A button with `data-grid-debug-toggle` toggles them and receives `aria-pressed`. The controller also exposes `toggle()` and `renderAll()`. The choice persists in the `brockmann_grid_debug` cookie. The overlay reads actual tracks and gutters, including nested grids. Horizontal lines start at the element with `data-brockmann-rhythm=""`. Use one origin for a continuous page.

For React or Next.js, keep the server-rendered content inside a small client boundary. Scope measurement to that boundary after hydration. Key it by the document revision when the text changes.

```tsx
"use client";
import { useLayoutEffect, useRef, type ReactNode } from "react";
import { typeset } from "@derklinke/brockmann/browser";

export function Reading({ children }: { children: ReactNode }) {
    const ref = useRef<HTMLDivElement>(null);
    useLayoutEffect(() => typeset(ref.current!), []);
    return <div ref={ref}>{children}</div>;
}
```

Use `<Reading key={slug}><Story /></Reading>`. The returned cleanup disconnects observers and restores original text nodes. Rerun after replacing content or switching themes. Width changes are observed. Fit static editorial text only. Keep live controls, changing counters and editors outside composed paragraphs. For a streamed section, mount its own boundary when it arrives without overlapping another observer. Do not rewrite React text before hydration.

### Display titles before React hydration

If a large title wraps before hydration, import `displayScript` from `@derklinke/brockmann/paint` in the server layout. Render the following inline script immediately after the server-rendered titles, in the same streamed segment. Load the stylesheet and preload the display face first.

```tsx
<script nonce={nonce} dangerouslySetInnerHTML={{ __html: displayScript }} />
```

The script measures display and poster titles already in the document. If a title is using a fallback, Brockmann remeasures it as soon as its matching font loads, even while other fonts are still loading. Temporary effects reserve the fitted size and whole rows without changing React’s attributes or text nodes. If the font fails, the fallback fit stays in place.

Call `typeset` on mount as shown above. It takes over pending measurements and fits the lines. Display and poster titles keep their original wrapping if the proposed breaks would change their height. A font that arrives after the first visible frame can still move text, so preload the correct face and weight and use a fallback with similar widths. Upgrading from 2.0.0 needs no new script or component props.

### First paint for static HTML and Astro

For server-rendered, non-hydrated pages, use the render gate instead of calling `typeset()` yourself. Preload the fonts you own. Mark critical links with `data-faces` containing CSS font shorthands separated by `|`. The scripts contain no consumer data. Apply your CSP nonce if required.

```astro
---
import "@derklinke/brockmann/styles.css";
import { headScript, bodyScript } from "@derklinke/brockmann/paint";
---
<html lang="en">
    <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <script>
            import { startTypography } from "@derklinke/brockmann/browser";
            startTypography();
        </script>
        <script is:inline type="module" id="type-ready" blocking="render" set:html={headScript}></script>
    </head>
    <body>
        <script is:inline set:html={bodyScript}></script>
        <main data-typo-root data-brockmann-rhythm="">
            <p class="typo-body">The path turns east at the bridge.</p>
        </main>
    </body>
</html>
```

Keep this order. The first module registers the fitter. The inline module waits for declared faces and signals it. The first body script releases the fallback after about 120 ms if the module or fonts are late. Content stays visible without JavaScript. Slow fonts can still cause a later refit. The `brockmann:ready` document event carries the standalone `observeRag` function from `/rag` for separately managed samples.

## Theme

Load one brand stylesheet after Brockmann. Set these custom properties on `:root` so inherited aliases resolve together. Supply your own licensed faces and weights. The defaults use Helvetica, Arial and sans-serif for reading and headings, plus a local monospace stack for code. No font files ship.

```css
:root {
    --brockmann-font-body: "Example Sans", Arial, sans-serif;
    --brockmann-font-heading: var(--brockmann-font-body);
    --brockmann-font-label: var(--brockmann-font-body);
    --brockmann-font-meta: "Example Mono", monospace;
    --brockmann-font-code: var(--brockmann-font-body);
    --brockmann-weight-body: 300;
    --brockmann-weight-control: 500;
    --brockmann-weight-label: 500;
    --brockmann-weight-meta: 400;
    --brockmann-weight-heading: 700;
    --brockmann-label-case: lowercase;
    --brockmann-heading-case: none;
    --brockmann-foreground: #232738;
    --brockmann-heading: #212959;
    --brockmann-muted: #56586b;
    --brockmann-accent: #9c253f;
    --brockmann-accent-contrast: white;
    --brockmann-background: #fffaf0;
    --brockmann-surface: #f5ebdf;
    --brockmann-focus: #0948c2;
    --brockmann-boundary: #727387;
}
```

The app owns the page background, focus outline, boundaries and filled controls. Use the corresponding tokens there. Body, heading, muted text, links and code surfaces consume their tokens directly. Use `.typo-nav` for navigation labels, `TypoMeta` for uppercase metadata, `.typo-control` on a native control and `.typo-url` for a literal address. Metadata inherits the label family and weight unless you set the two meta tokens. Code and URLs preserve case. A caption uses the reading face. Add `.typo-caption-row` when a caption occupies a full grid row. Use `<TypoH1 className="typo-display">` for a large title or `typo-poster` for short poster lettering. Both work on any heading level. They use steps 10 and 12 (149 and 233 px by default), switching to steps 7 and 8 of the narrow scale at 48rem. These are ceilings. The browser module measures the longest unbreakable run in the actual column and steps down the scale until it fits or reaches the base size. Very long strings can still wrap. The `typo-compact`, `typo-small` and `typo-micro` classes use steps 0, −½ and −2.

## Scale and grid

Set the scale once at the document boundary. A bare `TypoRoot` uses the same values as the CSS preset. To generate a different scale for an entire site, emit the following CSS after the default sheet at build time and use `<TypoRoot injectVars={false}>` to inherit it.

```js
import { renderTypoPresetVarsCss } from "@derklinke/brockmann/core";

const css = renderTypoPresetVarsCss({
    selector: ":root",
    config: { baseSize: 15, r: 1.2, lowercaseHeadings: false },
});
```

Change both inputs through the generator. Setting only two CSS properties leaves the other generated values unchanged. The base must be positive and the ratio greater than one.

| Measure | Rule | Default |
| --- | --- | --- |
| Step n | base × ratioⁿ | 16 px at step 0 |
| Reading size | step ½ | 17.89 px |
| Baseline and both gutters | step 2 | 25 px |
| Small unit | baseline ÷ 8 | 3.125 px |
| Caption and metadata | step −1, leading rounded up from base to eighths | 12.8 / 18.75 px |
| Heading levels 1–6 | steps 6, 4, 3, 2, 1, 0 | 61.04 to 16 px |
| Medium and large space | 4 and 8 rows | 100 and 200 px |

Headings use half-row leading rounded up, whole-row space above and half a row below. At widths up to 48rem the heading ratio is ratio³⁄⁴. The browser measures the actual font baseline and reserves the remaining part of a row. Use `snapToGridBottom` for a title whose last line should sit on its final grid line.

- `Grid` starts with one column and switches to five at 48rem. Set `columns={{ base: 2, md: 6 }}` for another composition. `rowsOnly` makes a single stack. A nested `subgrid` inherits the parent tracks on wide screens.
- `Grid.Item` (also `GridItem`) accepts `columnStart`, `columnSpan`, `rowStart` and `rowSpan`. Use a number or a responsive object. Column span also accepts `"full"`. Row spans count CSS tracks, not text baselines.
- `Spacer` reserves one row by default. `MediumSpace` and `LargeSpace` span all columns. Between grid items, the two adjacent gutters bring the total to six and ten rows.
- Give `TypoImage` and `TypoFigure` intrinsic width, height and alt text. At a fixed column width, `imageRows(height, baseline)` compares the two nearest whole-row frames and retains the larger fraction of the image. The frame uses centered cover cropping. Dimensions reserve the frame before lazy loading.
- For variable-height content, use `<div className="brockmann-block"><section>…</section></div>` inside the rhythm origin. Put borders, minimum heights and viewport sizing on the section. The auto-height wrapper adds the missing fraction of a row after its child and updates when it resizes. It can also wrap a control or card. Mount `typeset` on an ancestor.
- For a vertically centered stack, give a height or minimum height to a `brockmann-center` grid with one margin-free wrapper child. Place its top edge on the grid. Brockmann rounds the space above the child to the nearest row, recalculating when either box changes. For a viewport section, wrap the whole center in `brockmann-block` to align the next section too.
- Wrap arbitrary embeds in `.typo-media`. CSS `calc-size()` rounds supported auto-sized blocks up to the next row where available. Browsers without it keep natural height. Display math uses KaTeX struts for alignment. Load KaTeX styles and fonts in your app.

## Other entry points

- The root exports React components, including `TypoH1`–`TypoH6`, `TypoLead`, `TypoCaption`, `TypoList` and `TypoListItem`, `TypoLinkList`, `TypoCodeBlock` and the `TypoTable` family. The host implements clipboard actions.
- `/core` exposes the scale and grid helpers without React. For templates, combine `getGridContainerClassName`, `getGridContainerDataAttributes` and `serializeGridStyle(getGridContainerStyle(options))`. For items use `getGridItemClassName` and `serializeGridStyle(getGridItemStyle(options))`.
- `/rehype` exports `rehypeTypoClasses`. Add it to `markdown.rehypePlugins` in Astro or call `processor.use(rehypeTypoClasses)` after converting Markdown to HTML nodes. Wrap the rendered HTML in a typography root. For static HTML that bypasses rehype, `data-markdown-root` lets `typeset` add missing paragraph, table and code block markup before measurement. Those structural upgrades persist after cleanup.
- `/rag` exports `observeRag(root)` for line fitting alone. Keep ordinary spaces in prose. The fitter skips controls, authored breaks and rich embeds. It preserves inline links and falls back to browser wrapping on overflow. Phrase penalties and optional caption hyphenation target English.

## Migrating from 1.4

1. Install the release archive. Replace the individual CSS imports with `@derklinke/brockmann/styles.css`. Tailwind 4 projects using legacy RAL and spacing utilities can additionally import `/styles/tailwind.css` and `/styles/spacing.css`.
2. The React default changed from 13 and 1.33 to 16 and 1.25. Pass the former pair through the generator to retain the old scale inputs. Layout rules changed too, including row-based gutters and the new heading steps. Review breaks and remove local margin corrections.
3. Replace source paths with the public entries above. Mark the rhythm origin, add the browser lifecycle once and give images dimensions. Replace fixed gaps with grid tracks and spacers. Use brand tokens in place of application chart colors.

## Development and license

Run `npm ci`, `npm test` and `npm run pack:check` in the standalone checkout. Build regenerates `styles/presets/site.css`. Edit the template and scale implementation, then commit the generated file. Pack only with `npm pack ./dist`. The manual publish workflow verifies a tagged build against its GitHub release archive before attempting npm trusted publishing.

Brockmann is MIT licensed. Its rag engine directly adapts Jean Chen’s [Good Rag 0.4.2](https://www.npmjs.com/package/good-rag/v/0.4.2), copyright 2026 Jean Chen. The phrase penalties and dynamic programming solver come from `goodrag.js`. Brockmann measures unwrapped DOM ranges, fits to one column edge with 1.5 px of safety, restores original nodes on cleanup and schedules nearby text as the viewport changes. It loads the upstream Liang hyphenator and US English TeX patterns separately. See [the adaptation notes](https://github.com/derKlinke/brockmann/tree/v2.0.1/src/vendor/good-rag) and the distributed `GOOD-RAG.md` and `LICENSE.good-rag`. Preserve both the MIT notice and Gerard D.C. Kuiken’s 1990, 2004 and 2005 pattern notice when redistributing.
