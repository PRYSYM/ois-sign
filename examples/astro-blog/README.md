# Astro blog example

Static blog whose pages are signed at build time.

## Run

```bash
cd examples/astro-blog
npm install
npx ois-sign keygen ./signing-key.pem    # one-time
npm run build                             # builds + signs
npm run preview
```

`npm run build` runs `astro build` then `scripts/sign-all.mjs`, which walks
`dist/`, finds every `<article>` element, and inserts a hidden `<oisig>`
block before its closing tag.

## Adding posts

Drop new `.astro` files into `src/pages/` using the `Post` layout. Each
post will be picked up automatically by the post-build signer.

## Important

- `signing-key.pem` is your hardware-key analogue for this example. Treat
  it as a secret — keep it out of git.
- The first build with a fresh key will assign your blog a fresh
  three-symbol byline. Decide if that's the byline you want before
  publishing widely; rotating it later is a public migration event.
