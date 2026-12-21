# MindAR 1.2.5

From [mind-ar-js](https://github.com/hiukim/mind-ar-js), licensed under MIT (see `LICENSE`).

Copied from the npm package's `dist/` to avoid requiring its native `canvas` dependency during builds.

Import only `mindar-image.prod.js`:

```js
import { Controller, Compiler } from '../vendor/mindar/mindar-image.prod.js';
```
