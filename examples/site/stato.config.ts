import { defineConfig } from "statosphere";

export default defineConfig({
  site: "https://example.com",
  redirects: { "/about-us/": "/about/" },
  budgets: { component: 1536, pageJs: 4096 },
});
