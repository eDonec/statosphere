import { test } from "node:test";
test("ends by a signal", () => { process.kill(process.pid, "SIGSEGV"); });
