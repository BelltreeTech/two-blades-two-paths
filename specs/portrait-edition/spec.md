# Portrait reader

The reader presents twenty scenes in five chapters. English text remains selectable at every size. The iPhone 16 layout is a continuous vertical strip. Desktop and tablet layouts preserve each portrait’s composition and reading order.

Scene timing and camera positions are defined in [the portrait data](../../src/data/portrait.ts). Scroll, reading history, asset loading and reduced-motion handling live in [the reader engine](../../src/engine/). The [browser suite](../../tests/) covers the animated and static reading experiences.
