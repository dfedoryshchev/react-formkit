import React, { ReactNode } from 'react'
import BasicForm, { BasicFormProps } from './BasicForm'
import withSubmitButton from './withSubmitButton'

interface FormProps extends Omit<BasicFormProps, 'children'> {
    buttonLabel?: string
    children?: ReactNode
}

const FormWithButton = withSubmitButton(BasicForm)

// BasicForm plus an automatic loading-aware submit button. Use BasicForm
// directly when you want to supply your own submit control.
const Form: React.FC<FormProps> = ({ buttonLabel = 'Submit', children, ...formProps }) => {
    return (
        <FormWithButton {...formProps} buttonLabel={buttonLabel}>
            {children}
        </FormWithButton>
    )
}

export default Form
