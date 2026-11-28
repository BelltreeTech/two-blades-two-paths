# Two Blades, Two Paths — Beyond Number One

Sako practices to become better than she was yesterday. Mine wants to become the best. At a mountain dojo, the two friends take different paths to the same tournament final. This English read-aloud has 20 scenes, five chapters and 594 words.

[Read the cinematic edition on GitHub Pages](https://belltreetech.github.io/two-blades-two-paths/)

## Read locally

Use Node 22.12 or later. From this directory, run the following commands.

```sh
npm ci
npm run build
npm run preview -- --host 127.0.0.1 --port 4181 --strictPort
```

Open [the local reader](http://127.0.0.1:4181/two-blades-two-paths/). Scroll continuously or open a scene directly, for example [Sako's reply](http://127.0.0.1:4181/two-blades-two-paths/#scene-06). The page supports reverse scrolling, selectable English, reading-position restoration and the device's reduced-motion preference.

## Source and verification

Derived from [BelltreeTech’s One Sky, Many Stories](https://github.com/BelltreeTech/one-sky-many-stories/tree/53814a2e20ad0c242fe2a8bd6dabd9277506c3a5). The commit used for this edition is `53814a2e20ad0c242fe2a8bd6dabd9277506c3a5`. The original Git history, native scroll and reading-position engine, image loading, animation lifecycle, self-hosted fonts, testing tools and CI underpin this reader.

The production build checks the asset allowlist and packages dependency notices. The Pages workflow builds from `main`, runs the browser suite, and publishes the verified static files. [Browser test coverage](docs/reader-qa.md)

```sh
npm run typecheck
npm run build
npx --no-install playwright install chromium webkit
npm test
```
