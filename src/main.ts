// Import order matters: gsap-global must run before any module that reads
// `window.gsap`. All other modules are side-effect-free at import time.
import "./gsap-global";
import { bootWorld } from "./world";
import { initOwner } from "./owner";

// Capture the document before bootWorld() injects the HUD or creates the
// WebGL canvas. The owner publish flow clones this pristine copy, so published
// HTML never contains a pre-rendered HUD or a duplicate canvas.
const pristine = document.documentElement.cloneNode(true) as HTMLElement;

bootWorld();
initOwner(pristine);
