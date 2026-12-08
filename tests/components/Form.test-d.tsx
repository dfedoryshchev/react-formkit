import React from 'react'
import { describe, expectTypeOf, it } from 'vitest'
import { BasicForm, Form } from '../../src/form'

type FormProps = React.ComponentProps<typeof Form>
type BasicFormProps = React.ComponentProps<typeof BasicForm>

describe('Form props', () => {
    it('accepts every prop BasicForm accepts', () => {
        expectTypeOf<keyof BasicFormProps>().toExtend<keyof FormProps>()
    })

    it('types the submit-side props the same way BasicForm does', () => {
        expectTypeOf<FormProps['loadingOverlay']>().toEqualTypeOf<BasicFormProps['loadingOverlay']>()
        expectTypeOf<FormProps['resetOnSubmit']>().toEqualTypeOf<BasicFormProps['resetOnSubmit']>()
        expectTypeOf<FormProps['formLevelValidators']>().toEqualTypeOf<
            BasicFormProps['formLevelValidators']
        >()
    })

    it('compiles a Form carrying the overlay, the reset and form-level validators', () => {
        const form = (
            <Form onSubmit={() => {}} loadingOverlay resetOnSubmit formLevelValidators={[]}>
                <span />
            </Form>
        )
        expectTypeOf(form).toEqualTypeOf<React.JSX.Element>()
    })

    it('still takes a submit button label and optional children', () => {
        expectTypeOf<FormProps['buttonLabel']>().toEqualTypeOf<string | undefined>()
        expectTypeOf<{ onSubmit: () => void }>().toExtend<FormProps>()
    })
})
