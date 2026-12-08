# living-cast Specification

## Purpose
Zero-stress Sims-style character life: expressive rig poses, 1-gesture cutaway
Walk & Use, direct drag-to-feed, calm non-disruptive presence, wordless thought
bubbles, bounded social beats, and whole-house group moments — never wrecking
Rotem's staged dollhouse scenes and never adding scores or fail states.

## Requirements

### Requirement: Characters can be directed in one gesture from the cutaway
Picking up a character in the cutaway house SHALL highlight reachable usable
items and other characters across all rooms. Tapping within 48 design pixels of
a target SHALL walk her there and automatically perform the action (or hug) on
arrival, silently dropping the follow-up if the target vanished or became
occupied mid-walk.

### Requirement: Wordless thought bubbles invite cozy play without stress
At most two characters per building SHALL display a screen-space `72×72`
cut-paper thought cloud showing one context-aware icon. Ignoring a bubble MUST
have zero penalty; tapping it walks her straight to fulfill it and sparks a
cheerful reaction.

### Requirement: Social and whole-house group moments stay joyful and bounded
Arrival waves, side-by-side seated picture chats, and Cat-Lover Glow SHALL
respect a 25-second per-character cooldown. Dropping one character onto another
triggers a hug with hearts and steps her ~65px aside so dolls never stay
stacked. Writing at a whiteboard prompts up to two seated students to raise
their hands; whole cakes offer a candle pip for lighting and blowing out with
confetti; dining tables with edible food offer a Mealtime Gather pip that
respects sleeping, showering, and bathing characters.
