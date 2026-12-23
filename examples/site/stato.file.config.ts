import { defineConfig } from "statosphere";
import config from "./stato.config.ts";

export default defineConfig({ ...config, urls: "file", outDir: "dist-file" });
