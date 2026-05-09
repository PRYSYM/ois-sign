=== OIS Sign ===
Contributors: prysym
Tags: signature, identity, webauthn, passkey, content-provenance, decentralized
Requires at least: 6.0
Tested up to: 6.5
Requires PHP: 7.4
Stable tag: 0.1.0
License: MIT
License URI: https://opensource.org/licenses/MIT

Sign your posts with a hardware-backed OIS identity. Readers verify with the OIS Signed Web browser extension.

== Description ==

OIS Sign adds a "Sign this post" button to the Gutenberg editor. The button:

* Asks the browser for a passkey (creates one on first use, hardware-backed when available).
* Computes a deterministic canonical hash of the post content.
* Has the passkey sign the hash.
* Embeds an `<oisig>` block at the end of the post — invisible to readers but cryptographically verifiable.

Anyone running the OIS Signed Web browser extension sees a "Signed · ⚙-🌊-🔥" badge next to the post.

== Installation ==

1. Upload the `ois-sign` folder to `/wp-content/plugins/`.
2. Activate the plugin via the Plugins menu.
3. Build the JS library: `cd packages/sign-core && npm run build` (or copy `packages/sign-core/src` and `packages/sign-core/data` into `wp-content/plugins/ois-sign/lib/sign-core/`).
4. Configure the discovery server URL under Settings → OIS Sign.
5. Add the "OIS Sign" block to a post and click the button before publishing.

== Frequently Asked Questions ==

= Does this require an account? =

No. Your identity is derived from your browser passkey. Three Unicode symbols become your byline.

= Can I move my identity to a new device? =

Use a passkey provider that syncs (iCloud Keychain, Google Password Manager, 1Password, Bitwarden) — your private key follows. Otherwise, generate a new identity and use the OIS discovery server to publish both, telling readers about the migration.

= Will old signatures still verify after I edit a post? =

No. Editing the post changes the content hash. Re-sign after editing.

== Changelog ==

= 0.1.0 =
* Initial release.
