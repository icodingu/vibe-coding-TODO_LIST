import { defineConfig, loadEnv } from "vite";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

/** Vercel 등 CI는 .env 파일이 없고 process.env.VITE_* 만 넣어 줌 → 빌드 시 명시적으로 주입 */
function firebaseEnvDefine(mode) {
  const loaded = loadEnv(mode, projectRoot, "");
  const pick = (key) => loaded[key] ?? process.env[key] ?? "";
  const keys = [
    "VITE_FIREBASE_API_KEY",
    "VITE_FIREBASE_AUTH_DOMAIN",
    "VITE_FIREBASE_PROJECT_ID",
    "VITE_FIREBASE_STORAGE_BUCKET",
    "VITE_FIREBASE_MESSAGING_SENDER_ID",
    "VITE_FIREBASE_APP_ID",
    "VITE_FIREBASE_MEASUREMENT_ID",
    "VITE_FIREBASE_DATABASE_URL",
  ];
  /** @type {Record<string, string>} */
  const define = {};
  for (const k of keys) {
    define[`import.meta.env.${k}`] = JSON.stringify(pick(k));
  }
  return define;
}

export default defineConfig(({ mode }) => ({
  root: projectRoot,
  envDir: projectRoot,
  envPrefix: "VITE_",
  publicDir: path.join(projectRoot, "public"),
  define: firebaseEnvDefine(mode),
  build: {
    target: "es2022",
  },
  server: {
    open: true,
    port: 5173,
  },
}));
