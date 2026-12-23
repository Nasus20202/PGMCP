import { bundleWorker } from '@mcp-commons/e2e';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    /** Directory with the bundled Worker (`worker.js`). */
    bundleDir: string;
  }
}

export default function setup(project: TestProject): void {
  project.provide('bundleDir', bundleWorker());
}
