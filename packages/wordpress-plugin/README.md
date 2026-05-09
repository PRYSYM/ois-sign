# OIS Sign — WordPress plugin

Adds a "Sign this post" button to the Gutenberg block editor. Embeds an
`<oisig>` block at the end of the post on save.

## Install (development)

```bash
# Build the JS library into the plugin's lib folder:
node packages/wordpress-plugin/build.mjs
```

Copy the entire `packages/wordpress-plugin/` directory to your WordPress
install as `wp-content/plugins/ois-sign/`.

```bash
cp -r packages/wordpress-plugin /path/to/wp-content/plugins/ois-sign
```

Activate "OIS Sign" in **Plugins**. Then:

1. Go to **Settings → OIS Sign**.
2. (Optional) Set the discovery server URL.
3. (Optional) Tick "Embed public key inline" for fully offline verification.

## Use

1. Edit a post.
2. Insert the **OIS Sign** block (search blocks for "OIS").
3. Click **Sign this post**. Your browser asks for a passkey; on first use
   it creates one.
4. The sig is appended to the post content. Publish or save.

## Local development with WordPress

The fastest local stack:

```bash
# wp-env (official):
npm i -g @wordpress/env
cd packages/wordpress-plugin
wp-env start
# → http://localhost:8888
```

`wp-env start` mounts the current directory as the plugin and brings up a
fresh WP install. Activate OIS Sign at the **Plugins** screen.

Alternative: any local stack (LocalWP, MAMP, Lando, ddev) — just copy/symlink the
plugin folder into `wp-content/plugins/`.

## Files

| Path | What |
|---|---|
| `ois-sign.php` | Main plugin file — registers block, settings page, kses allowance |
| `block/block.json` | Block metadata |
| `block/edit.js` | Editor UI — passkey + sign + insert |
| `block/style.css` | Editor styles |
| `block/render.php` | Front-end render (returns nothing — sig lives in post body) |
| `lib/sign-core/` | Built copy of `@ois/sign-core` (ESM) |
| `readme.txt` | WordPress.org plugin directory readme |

## Caveats

- The passkey is bound to the WP origin. Moving WP between domains will
  produce a different signing identity.
- WordPress' `wp_kses` content filter is patched to allow the `<oisig>`
  custom element so it isn't stripped on save.

## License

MIT.
