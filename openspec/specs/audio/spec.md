# audio Specification

## Purpose
Zero-asset procedural Web Audio foley that makes placing furniture, flipping
switches, pouring drinks, eating, cooking, showering, and unlocking secret codes
feel tactile and alive — with zero background music loop and a prominent
parent-friendly mute control.

## Requirements

### Requirement: Foley is synthesized procedurally with zero audio assets
All sound cues (`tap`, `drop`, `switch`, `pour`, `munch`, `sizzle`, `ovenDing`,
`shower`, `purr`, `cheer`, `unlockHarp`) SHALL be generated via Web Audio API
oscillators and filtered noise with subtle pitch jitter, requiring no audio
files or network calls.

#### Scenario: Missing or blocked Web Audio API
- **WHEN** the runtime lacks `AudioContext` or rejects playback
- **THEN** playing a cue fails silently and gameplay continues undisturbed

### Requirement: Audio can be muted in one tap and never plays in a pocket
A persistent `72×72` Mute toggle MUST be reachable on the Menu, Street, and
Cutaway screens clear of destructive and paint controls. The audio context MUST
resume safely on first `pointerdown` and suspend automatically when the app goes
hidden.

#### Scenario: Muting audio
- **WHEN** Rotem or a parent taps the Mute button
- **THEN** playback stops immediately and the muted preference persists under `rotem.muted`
- **AND** reopening the app remembers the muted state
