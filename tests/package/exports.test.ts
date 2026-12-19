import { readFileSync } from 'node:fs'
import { describe, it, expect } from 'vitest'
import viteConfig from '../../vite.config'

type ExportTarget = string | Record<string, string>

const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as {
    files: string[]
    sideEffects: string[]
    exports: Record<string, ExportTarget>
}

const emittedStylesheet = (): string => {
    const lib = viteConfig.build?.lib
    if (!lib || typeof lib.cssFileName !== 'string') {
        throw new Error('vite.config.ts does not name the library stylesheet')
    }
    return `./dist/${lib.cssFileName}.css`
}

describe('package exports', () => {
    it('exposes the stylesheet the library build emits', () => {
        expect(pkg.exports['./styles.css']).toBe(emittedStylesheet())
    })

    it('ships the stylesheet and keeps it out of tree-shaking', () => {
        const target = pkg.exports['./styles.css'] as string
        expect(pkg.files).toContain(target.split('/')[1])
        expect(pkg.sideEffects).toContain('**/*.css')
    })
})
