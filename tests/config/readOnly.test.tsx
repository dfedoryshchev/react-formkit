// @vitest-environment jsdom
import React from 'react'
import { beforeAll, describe, it, expect, vi } from 'vitest'
import { render, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MantineProvider } from '@mantine/core'
import { BasicForm } from '../../src/form'
import { ConfigFields, RendererProvider, useFormFromConfig } from '../../src/config'
import type { FieldRendererRegistry, FormConfig } from '../../src/config'
import type { ControlType } from '../../src/controls/Control'
import { mantineRenderers } from '../../src/adapters/mantine'

// jsdom lacks matchMedia, ResizeObserver and scrollIntoView; Mantine's
// provider, Select dropdown and selected-option scroll each call one unguarded.
beforeAll(() => {
    Object.defineProperty(Element.prototype, 'scrollIntoView', {
        configurable: true,
        value: () => {},
    })
    vi.stubGlobal(
        'ResizeObserver',
        class {
            observe() {}
            unobserve() {}
            disconnect() {}
        },
    )
    Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        value: (query: string) => ({
            matches: false,
            media: query,
            onchange: null,
            addEventListener: () => {},
            removeEventListener: () => {},
            addListener: () => {},
            removeListener: () => {},
            dispatchEvent: () => false,
        }),
    })
})

const Harness: React.FC<{
    config: FormConfig
    renderers?: FieldRendererRegistry
    onSubmit: (values: Record<string, unknown>) => void
}> = ({ config, renderers, onSubmit }) => {
    const { defaults, fields, schema } = useFormFromConfig(config)
    const form = (
        <BasicForm onSubmit={onSubmit} validationSchema={schema} defaultValues={defaults}>
            <ConfigFields config={fields} />
            <button type="submit">Submit</button>
        </BasicForm>
    )
    return renderers ? (
        <MantineProvider env="test">
            <RendererProvider renderers={renderers}>{form}</RendererProvider>
        </MantineProvider>
    ) : (
        form
    )
}

const mount = (config: FormConfig, renderers?: FieldRendererRegistry) => {
    const onSubmit = vi.fn()
    const { container } = render(
        <Harness config={config} renderers={renderers} onSubmit={onSubmit} />,
    )
    const input = () => {
        const el = container.querySelector<HTMLElement>('input:not([type="hidden"]), textarea')
        if (!el) throw new Error('no input rendered')
        return el
    }
    return {
        input,
        onSubmit,
        submit: () => fireEvent.click(within(container).getByRole('button', { name: 'Submit' })),
    }
}

const options = [
    { value: 'ca', label: 'Canada' },
    { value: 'fr', label: 'France' },
]

const textEntryTypes: ControlType[] = [
    'text',
    'email',
    'url',
    'password',
    'numeric',
    'textarea',
    'autocomplete',
    'date',
    'time',
    'datetime',
]

const registries: [string, FieldRendererRegistry | undefined][] = [
    ['the native renderer', undefined],
    ['the Mantine renderers', mantineRenderers],
]

describe.each(registries)('readOnly on a config field through %s', (_, renderers) => {
    it.each(textEntryTypes)('renders a read-only %s input', (type) => {
        const { input } = mount([{ name: 'field', type, label: 'Field', readOnly: true }], renderers)
        expect(input()).toHaveAttribute('readonly')
    })

    it.each(textEntryTypes)('leaves a %s input editable without it', (type) => {
        const { input } = mount([{ name: 'field', type, label: 'Field' }], renderers)
        expect(input()).not.toHaveAttribute('readonly')
    })

    it('ignores typing and submits the default', async () => {
        const { input, onSubmit, submit } = mount(
            [{ name: 'field', type: 'text', label: 'Field', defaultValue: 'kept', readOnly: true }],
            renderers,
        )
        await userEvent.type(input(), 'changed')
        submit()
        await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
        expect(onSubmit.mock.calls[0][0]).toEqual({ field: 'kept' })
    })
})

describe('readOnly on the Mantine choice inputs', () => {
    it('renders a read-only multi-autocomplete input', () => {
        const { input } = mount(
            [{ name: 'field', type: 'multi-autocomplete', label: 'Field', options, readOnly: true }],
            mantineRenderers,
        )
        expect(input()).toHaveAttribute('readonly')
    })

    it.each<ControlType>(['select', 'multiselect'])(
        'keeps the %s options closed and submits the default',
        async (type) => {
            const defaultValue = type === 'select' ? 'ca' : ['ca']
            const { input, onSubmit, submit } = mount(
                [{ name: 'field', type, label: 'Field', options, defaultValue, readOnly: true }],
                mantineRenderers,
            )
            await userEvent.click(input())
            const france = screen.queryByRole('option', { name: 'France', hidden: true })
            if (france) expect(france.closest('[data-hidden]')).not.toBeNull()
            submit()
            await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1))
            expect(onSubmit.mock.calls[0][0]).toEqual({ field: defaultValue })
        },
    )
})
