import { defineConfig } from 'vitest/config'
import { resolve } from 'path'

export default defineConfig({
    resolve: {
        alias: { '@': resolve(process.cwd(), 'src') },
    },
    test: {
        globals: true,
        // default to node (fast); DOM test files opt in with a
        // `// @vitest-environment jsdom` docblock.
        environment: 'node',
        setupFiles: ['./tests/setup.ts'],
        // run files sequentially - avoids jsdom worker-timeout flakiness here.
        fileParallelism: false,
        typecheck: {
            enabled: true,
            include: ['tests/**/*.test-d.{ts,tsx}'],
            tsconfig: './tsconfig.typecheck.json',
        },
        coverage: {
            provider: 'v8',
            include: ['src/**/*.{ts,tsx}'],
            exclude: ['src/**/*.d.ts'],
            reporter: ['text-summary'],
            thresholds: {
                statements: 95,
                branches: 87,
                functions: 96,
                lines: 97,
            },
        },
    },
})
