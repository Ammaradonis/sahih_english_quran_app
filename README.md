# The Noble Quran — Immersive Edition

A deployment-ready static front-end that transforms the Sahih International dataset into a dramatic, high-contrast reading experience without changing a single verse character.

## What It Does

- Preserves the Quran text exactly as provided in `en.sahih.txt`
- Parses `[surah]|[ayah]|[text]` input safely, including spaced pipe variants
- Renders each surah as a full-width atmospheric section with a consistent design system
- Styles verse numbers in neon, surah titles in royal gold, and divine references with a glow effect
- Applies subtle mercy and warning undertones through lexical tone detection only
- Uses scroll-triggered reveal animation plus focus mode for the verse most visible in the viewport
- Ships as a static site suitable for Netlify with no framework build output required

## Project Structure

```text
/project-root
  /public
    favicon.svg
  /scripts
    serve.mjs
    verify.mjs
  /src
    /components
      components.js
    /styles
      main.css
    /data
      en.sahih.txt
      surahs.js
    /utils
      app.js
      tone.js
  index.html
  package.json
  netlify.toml
  README.md
```

## Local Usage

```bash
npm run dev
```

The site is served at `http://localhost:3000`.

## Verification

```bash
npm run verify
```

The verification script checks:

- required folders and files exist
- source and bundled dataset hashes match
- verse count is `6236`
- surah count is `114`
- surahs run from `1` through `114`
- ayah numbering is continuous within each surah
- required reusable component factories are present

## Netlify Deployment

`netlify.toml` is already configured.

1. Push this folder to a Git repository.
2. Import the repo into Netlify.
3. Netlify will run `npm run verify`.
4. Publish directory remains `.`.

You can also drag the folder directly into Netlify Drop. Since the site is static, no generated `dist` directory is needed.

## Integrity

The project changes presentation only:

- no verse text is paraphrased
- no verse text is summarized
- no verse text is reinterpreted
- no verse text is removed

All visual emphasis is implemented through wrappers, classes, spacing, animation, and layout.
