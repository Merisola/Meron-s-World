export {};

declare global {
  interface Window {
    /** Compatibility global for the guards carried over from the original app. */
    gsap?: unknown;
    /** Owner-only artifact API supplied by the host environment. */
    claude?: {
      use(name: "user" | "artifact"): Promise<any>;
    };
    /** Test-build-only escape hatch used to hash the exact embedded document. */
    __PLAIN_TEMPLATE__?: string;
    /** Test-build-only read-only world state, enabled with `?__world=1`. */
    __WORLD__?: {
      readonly x: number;
      readonly z: number;
      readonly discovered: string[];
      readonly openId: string | null;
      readonly finale: boolean;
    };
  }
}
