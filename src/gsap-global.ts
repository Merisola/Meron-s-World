import { gsap } from "gsap";

// Side-effect module: imported before every world/UI module so the existing
// `if (window.gsap)` guards keep behaving exactly like the CDN build.
window.gsap = gsap;

export {};
