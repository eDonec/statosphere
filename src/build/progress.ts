export type Step = "config" | "read" | "follow" | "compile" | "link" | "styles" | "load" | "render" | "scripts" | "compare" | "finish" | "write";

export type Progress = (step: Step, done?: number, of?: number) => void;
