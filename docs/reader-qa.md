# Browser verification

The Playwright suite runs against the built reader at `/two-blades-two-paths/`. The three projects cover iPhone 16 WebKit (393 × 852), iPad WebKit, and desktop Chromium. The independent [story fixture](../tests/fixtures/story-oracle.json) checks all twenty passages, their reading order, the chapter text, and the six score states.

Run the commands in the [project README](../README.md) to build and test the site. Tests cover continuous scrolling, reading-position restoration, a delayed or interrupted startup, portrait loading and recovery, page zoom, reduced motion, and the camera and light cues of each chapter. The Pages workflow runs these checks before packaging the site.
