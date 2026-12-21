// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, nitro (build-only using cloudflare as a default target),
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig, type LovableViteTanstackOptions } from "@lovable.dev/vite-tanstack-config";

type NitroRolldownWarning = { code?: string; message?: string };
type NitroConfigWithRolldown = Exclude<LovableViteTanstackOptions["nitro"], boolean | undefined> & {
  rolldownConfig?: {
    onwarn?: (warning: NitroRolldownWarning, warn: (warning: NitroRolldownWarning) => void) => void;
  };
};

const nitroConfig: NitroConfigWithRolldown = {
  preset: "node-server",
  rolldownConfig: {
    onwarn(warning, warn) {
      if (
        warning.code === "MODULE_LEVEL_DIRECTIVE" ||
        warning.code === "EVAL" ||
        warning.code === "CIRCULAR_DEPENDENCY" ||
        warning.code === "THIS_IS_UNDEFINED" ||
        warning.code === "EMPTY_BUNDLE"
      ) {
        return;
      }
      warn(warning);
    },
  },
};

export default defineConfig({
  nitro: nitroConfig as LovableViteTanstackOptions["nitro"],
  hmrGate: false,
  vite: {
    build: {
      chunkSizeWarningLimit: 1500,
    },
    server: {
      host: "0.0.0.0",
      port: 3000,
      allowedHosts: true,
    },
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
