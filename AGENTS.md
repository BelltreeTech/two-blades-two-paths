# Two Blades, Two Paths

This checkout owns the cinematic web edition. Its parent is the One Sky, Many Stories reader at commit 53814a2e20ad0c242fe2a8bd6dabd9277506c3a5. Keep the production packet, character sheet, PNG masters and PDF outside this repository.

The production packet's storyboard/pages.json owns the English passages, order, beats and scores. Import its accepted artwork using scripts/prepare_web_assets.py in the packet. Use the generated WebP files and actual dimensions in src/data/story.json. The final match scoreboard lists Sako first and Mine second.

Keep the existing native scroll, reading history, bounded image loading and recovery, GSAP on-entry lifecycle, selectable HTML, self-hosted fonts and static reduced-motion reading. Portrait plates retain their complete aspect ratio across viewports.

Run npm ci, npm run typecheck, npm run build and npm test. Inspect all twenty scenes in 393 × 852 WebKit at the configured base path. Obtain the owner's approval of the target and visibility before adding a remote, pushing or publishing.
