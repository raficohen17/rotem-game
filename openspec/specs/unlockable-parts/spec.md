# unlockable-parts Specification

## Purpose
Device-level code unlocks for special Character Creator parts and hidden Street Mailbox gift parcels.

## Requirements

### Requirement: Salted hashes keep codes out of shipped files
Unlock codes MUST be 6 lowercase letters checked against salted SHA-256 hashes (`sha256("${id}:${code}")`). Plaintext codes MUST NEVER appear in any shipped file. Wrong codes SHALL gently shake the field with zero error text and zero lockout.

### Requirement: Mailbox surprise gifts match without spoiling the parcel
`LOCKED_GIFTS` SHALL define hidden room items stored in `rotem.unlocks` as `item:<itemId>`. `redeemAnyGift(code, unlocked)` SHALL match a typed 6-letter code against any unredeemed gift so the parcel stays wrapped until unlocked, and `tools/make_code.js` SHALL support minting hashes for both `LOCKED_PARTS` and `LOCKED_GIFTS`.
