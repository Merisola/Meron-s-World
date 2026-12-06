// The #content JSON remains the runtime source of truth: the owner editor
// replaces this tag when publishing, so content is read from the DOM rather
// than imported directly.
//
// This module only reads the DOM at import time. It never mutates it, which
// keeps the pristine clone in main.ts valid.
export const C: any = JSON.parse(
  (document.getElementById("content") as HTMLElement).textContent as string,
);
