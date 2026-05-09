# FAQ

## Identity

### Why three symbols, not a username?

Symbols are deterministic. Same key → same three symbols, every time.
Usernames need a registry, registries need authority, authority becomes a
single point of compromise. Symbols just *are* — derived from your public
key. No one can take them away.

### Can two people end up with the same symbol-id?

Probability collisions exist mathematically (5390 × 5389 × 5388 ≈ 1.56×10¹¹
combinations) but never matter at internet scale: at one billion users
expected collisions are < 0.001. The discovery server enforces uniqueness
at publish time as belt-and-suspenders.

### What if I want to use my real name?

OIS Sign is designed to be pseudonymous — not anonymous, not real-name.
You can put your symbol-id in your LinkedIn / Substack / GitHub profile so
readers know to look for it. That's a *correlation* you choose; the
protocol doesn't enforce or reveal anything.

### Can I rotate my key?

A key rotation produces a *different* symbol-id. There is no "I am still
the same person." migration; that's a property of the protocol, not a bug.
If you must rotate (e.g. lost device with no passkey sync), publish both
symbols on your blog: "I used to be ⚙-🌊-🔥; I am now ⚒-🌳-✨."

## Signing

### Will old signatures still verify after I edit a post?

No. Editing the post changes the canonical hash. Re-sign after editing.
This is a feature, not a bug — readers can trust that "signed" means
"signed exactly this byte-for-byte."

### What if a writer wants to delete a signed post?

The signature stays cryptographically valid for any archived copy. The
discovery server allows the writer to mark the key-id as deprecated
(future spec extension), but past signatures cannot be revoked. The web
remembers.

### Why not include a timestamp authority?

`signed-at` is set by the signer and not authority-anchored. v1 trusts the
clock. v2 may add an optional notary. For most use-cases (a "this post
was written by the same human" badge), accurate timestamps are not
load-bearing.

## Verification

### Does verification require internet?

No, if the signature block embeds the public key (`data-public-key-spki`)
or the verifier has cached the key. The discovery server is optional —
useful for size and discoverability but not for correctness.

### What does VERIFIED_ONLINE vs VERIFIED_OFFLINE mean?

`VERIFIED_ONLINE` — the verifier *just* fetched the key from a discovery
server. `VERIFIED_OFFLINE` — the verifier used a cached or inline key,
without consulting the network. Both are correct verifications; the
distinction matters only when freshness is a concern (e.g. revocation,
which v1 doesn't support yet).

### Does this protect against AI-generated impersonation?

Yes for the byline, no for the words. An AI cannot forge ⚙-🌊-🔥's
signature without their private key (P-256 ECDSA, infeasible to break).
But the symbol identifies the *author*, not the *truthfulness* of the
content; ⚙-🌊-🔥 can sign nonsense, and readers must still evaluate the
nonsense on its merits. What you get is "the same human who runs that
blog wrote this exact text."

## Security

### What if my device is stolen?

Hardware-backed passkeys require user verification (biometric, PIN). A
thief with the unlocked device can sign as you. There is no remote
revocation in v1.

Mitigations:
- Use a passkey provider with sync (iCloud Keychain, 1Password, Bitwarden).
- Configure passkey OS-level lock to require biometric/PIN every use.
- Plan to rotate to a new symbol if a device is lost.

### Can a hostile discovery server lie about my key?

Yes — but the verifier re-derives the symbol-id from whatever SPKI the
server returns. A swapped key produces a swapped symbol; the signature
will still pass crypto, but the verifier sees that the claimed symbol
doesn't match, and reports `INVALID`. The hostile server cannot
impersonate ⚙-🌊-🔥.

The remaining attack — a server returning a valid key for a *different*
symbol — fails because the verifier compares against the symbol-id baked
into the signature block.

## Adoption

### Why should a writer add this?

If you write online and want a way for readers to tell your posts apart
from impersonators and AI scrapers, *without* losing privacy or paying
for a verification badge, this is the only protocol today that does that
job for individuals.

### Is there a roadmap?

`@ois/sign-core` + browser extension + WordPress plugin are v0.1. Once
spec hits v1 (after ~6 months of dogfooding), the format is frozen
forever — v2 will be a new prefix, never a breaking change in place.

Future: image / EXIF signing, federated discovery, mobile SDKs, journalism
byline integration.
