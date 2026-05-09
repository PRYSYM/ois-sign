# OIS-SIGN-v1: Verification Flow

**Status:** Draft v1
**Last updated:** 2026-05-05

A verifier reads content, finds signature blocks, and assigns each a trust
state. This document defines the state machine.

## 1. Trust states

| State | Meaning |
|---|---|
| `VERIFIED_ONLINE` | Signature valid AND public key was confirmed via discovery server lookup. |
| `VERIFIED_OFFLINE` | Signature valid using cached or inline public key. Discovery not consulted, or discovery unreachable. |
| `UNVERIFIED` | No signature block, or block found but no public key resolvable. |
| `INVALID` | Block found, public key resolved, but cryptographic / structural check failed. |

`INVALID` is *strictly worse* than `UNVERIFIED`. A reader UI MUST visually
distinguish them (e.g. red badge vs. neutral / no badge).

## 2. Verification algorithm

Given `content` and a parsed `sig`:

1. **Resolve the public key.** Try in this order:
   1. An explicit `publicKeySpki` passed by the caller.
   2. `sig.public-key-spki` (inline key from the block).
   3. `resolvePublicKey(sig.key-id)` callback (typically queries `sig.discovery`).
   If none yields bytes, return `UNVERIFIED` with reason `"public key not resolvable"`.
2. **Match key-id.** Compute `keyId(spki) = SHA-256(SPKI)[0:8]` as 16 hex chars.
   If `sig.key-id !== keyId`, return `INVALID` with reason `"key-id mismatch"`.
3. **Re-derive symbol-id.** Apply the OIS derivation algorithm to the SPKI.
   If the result differs from `sig.symbol-id`, return `INVALID` with reason
   `"symbol-id does not derive from public key"`. This is what makes key swap
   undetectable: a hostile discovery server cannot return a different SPKI
   for the same symbol without changing the symbol.
4. **Recompute content hash.** Run canonicalization (specs/canonicalization.md)
   on `content` with `sig.scope` and `format`. Compare with `sig.content-hash`.
   If they differ, return `INVALID` with reason `"content hash mismatch"`.
5. **Verify the signature.**
   - **raw mode** (default, or `sig.mode === "raw"`): verify
     ECDSA-P256-SHA256 over `signed_bytes` (see signature-block.md §6) using
     the resolved SPKI.
   - **webauthn mode** (`sig.mode === "webauthn"` or `auth-data` present):
     1. Decode `clientDataJSON`. Require `type === "webauthn.get"`.
     2. Require `clientDataJSON.challenge === base64url(SHA-256(signed_bytes))`.
     3. Verify ECDSA-P256-SHA256 over `authData || SHA-256(clientDataJSON)`.
        WebAuthn signatures are DER-encoded; verifiers must convert to raw
        `r||s` before passing to WebCrypto.
   If signature does not verify, return `INVALID` with reason `"signature does not verify"`.
6. **Decide online vs offline.** If the SPKI came from a discovery resolver
   AND the resolver explicitly reported `online: true` (it actually fetched
   from the network this run), the result is `VERIFIED_ONLINE`. Otherwise
   `VERIFIED_OFFLINE`.

## 3. Caching, TOFU, and key swaps

Verifiers SHOULD cache resolved `(key-id → SPKI)` mappings indefinitely
(suggested cap: 5 MB / 1 year). On every lookup:

- If `key-id` is known and the resolver returns a different SPKI, surface a
  TOFU warning. Do NOT silently accept. The user/operator decides whether
  to overwrite.
- An aggressive cache makes most verifications offline after first contact.

## 4. Reader UI rules

The visible badge is the recognizable byline. Recommended:

- `VERIFIED_ONLINE` → green dot, badge text: `Signed · ⚙-🌊-🔥`.
- `VERIFIED_OFFLINE` → yellow dot, same badge text plus `(offline)` tooltip.
- `UNVERIFIED` → no badge, OR neutral grey if the surface explicitly opts in.
- `INVALID` → red dot, badge text: `Invalid signature`. Click for explanation.

The badge displays the **symbol** (`⚙-🌊-🔥`), not the alias. The alias is
secondary and shown on hover/click. Do NOT display "verified by Kathir" or
any real-name claim — OIS is pseudonymous.

## 5. Threats and how this flow defends

| Threat | Defense |
|---|---|
| Replay sig on different content | Step 4 (content hash mismatch). |
| Hostile discovery returns wrong key | Step 3 (re-derive symbol from key). |
| Forged signature without private key | Step 5 (P-256 ECDSA — computationally infeasible). |
| AI-generated post claiming to be ⚙-🌊-🔥 | Step 5 fails — no private key. |
| Sig stripped by platform | Step 1 returns `UNVERIFIED`, never falsely `VERIFIED`. |
| Author's old key compromised | Out of scope for v1. Future: discovery server `revoked_at` field. |

## 6. Implementation notes

- A document MAY contain multiple signature blocks (e.g. a comment thread
  where each comment is signed separately). Each block is verified
  independently.
- A signature block MUST appear after the content it signs.
- Implementations should not throw on malformed blocks; they should treat
  parse failure as `UNVERIFIED` and continue scanning.
