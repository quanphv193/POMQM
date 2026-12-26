// Entry point of the standalone version (one HTML file, no Excel). tools/build-standalone.mjs swaps core/excel.js for web/book.js.
import { mount } from './book.js';
mount();
window.OMQM_WEB = true;
window.Office = { onReady: (f) => f() };
await import('../app.js');
