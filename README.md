# react-formkit

Describe a form once and render it with the components you already use.

react-formkit is a React + TypeScript form layer on React Hook Form and Zod. You declare the
fields once, as JSX or as a plain data config, and the library derives everything else from that
one declaration: the Zod schema, the default values, the required markers, the validation
messages and the rendered controls. A config is drawn through a renderer registry, so the same
config renders with the built-in native controls, with Mantine, or with renderers you write.

```tsx
import { SchemaForm, type FormConfig } from '@react-formkit/core'
import { mantineRenderers } from '@react-formkit/core/mantine'

const signup: FormConfig = [
    { name: 'fullName', type: 'text', label: 'Full name', validation: ['required'] },
    { name: 'email', type: 'email', label: 'Email', validation: ['required', { rule: 'email' }] },
    { name: 'age', type: 'numeric', label: 'Age', validation: [{ rule: 'min', value: 18 }] },
]

// native controls
<SchemaForm config={signup} onSubmit={save} buttonLabel="Sign up" />

// the same config, drawn with Mantine inputs (inside your MantineProvider)
<SchemaForm config={signup} renderers={mantineRenderers} onSubmit={save} buttonLabel="Sign up" />
```

## What you get

- **One declaration, every derived piece.** A config produces its own Zod schema and defaults; a
  JSX form reads its required markers straight from your schema. No second list of fields to keep
  in step.
- **Forms as data.** A config is a plain array, so it can come from an API, a CMS, a feature flag
  or a model's output. `examples/form-from-prompt` renders one loaded from a JSON file.
- **A renderer seam.** The config path resolves every field to a renderer before drawing it.
  The native renderer is the default, a Mantine registry ships in the package, and any other kit is
  a registry of your own.
- **Eighteen control types** through one `type` prop, from `text` to `phone`.
- **Validation that stays yours.** Ready-made Zod validators, debounced async checks with a
  per-field pending flag, cross-field rules, and one message map you can translate app-wide or
  per form.
- **Nested values.** Groups submit as objects, repeated groups as arrays of objects, and
  conditional fields validate only while they are visible.
- **Submission states.** A loading overlay that holds focus, a success callback that receives what
  your handler returned, and success content that takes the form's place.
- **Guides for coding agents** in the package itself: `CLAUDE.md` for code that uses the library,
  `AGENTS.md` for changes to it, `llms.txt` as the index.

## Install

```bash
npm install @react-formkit/core
# peer dependencies
npm install react react-dom react-hook-form @hookform/resolvers zod
# also required: the package root imports the multiselect and phone controls
npm install react-select react-phone-input-2
```

The peers are React 19, react-hook-form 7.58+, `@hookform/resolvers` 5.1+, 6 or 7, and Zod 4.3+
(Zod 3 is not supported). `react-select` and `react-phone-input-2` are not optional: the package
root imports `MultiSelectInput` and `PhoneInput` at the top level, so importing anything from
`@react-formkit/core` resolves both, even in a form that uses neither control.

The native controls' stylesheet is a separate file, not pulled in by the JavaScript. Import it once,
next to your app's entry point:

```ts
import '@react-formkit/core/styles.css'
```

It holds the `--fk-*` defaults, the controls' own rules and the phone input's styles.

For Mantine, add `@mantine/core` and `@mantine/hooks` 9. They are optional peers, reached only
through `@react-formkit/core/mantine`; nothing on the package root imports Mantine.

## Two ways to build a form

Both go through the same runtime. Pick by where the fields come from.

### JSX, when the form is known when you write it

```tsx
import { Form, FormField } from '@react-formkit/core'
import { z } from 'zod'

const schema = z.object({
    name: z.string().min(2, 'Too short'),
    email: z.string().email(),
    role: z.string().min(1),
})

const roles = [
    { label: 'Developer', value: 'dev' },
    { label: 'Designer', value: 'design' },
]

const ProfileForm = () => (
    <Form validationSchema={schema} onSubmit={console.log} buttonLabel="Save">
        <FormField name="name" type="text" label="Name" />
        <FormField name="email" type="email" label="Email" />
        <FormField name="role" type="select" label="Role" options={roles} />
    </Form>
)
```

The required marker comes from the schema: an optional or nullable field goes unmarked, and a
string field is marked once it has `min(1)` or comes from the `required()` validator. `Form`
renders a loading-aware submit button; `BasicForm` is the same pipeline when you bring your own.

### A config, when the fields come from data

```tsx
import { Form, ConfigFields, useFormFromConfig, type FormConfig } from '@react-formkit/core'

const config: FormConfig = [
    { name: 'fullName', type: 'text', label: 'Full name', validation: ['required', { rule: 'minLength', value: 2 }] },
    { name: 'email', type: 'email', label: 'Email', validation: ['required', { rule: 'email' }] },
    { name: 'age', type: 'numeric', label: 'Age', validation: [{ rule: 'min', value: 18 }] },
]

function SignupForm() {
    const { defaults, fields, schema } = useFormFromConfig(config)
    return (
        <Form defaultValues={defaults} validationSchema={schema} onSubmit={console.log}>
            <ConfigFields config={fields} />
        </Form>
    )
}
```

`useFormFromConfig` derives the defaults and the Zod schema; `ConfigFields` draws the fields.
When nothing goes between the two, `SchemaForm` is the same form in one element:

```tsx
import { SchemaForm } from '@react-formkit/core'

<SchemaForm config={config} onSubmit={console.log} buttonLabel="Sign up" />
```

The rules a config can carry are `required`, `minLength`, `maxLength`, `min`, `max`, `pattern` and
`email`, each with an optional `message`. The derived values are memoised on the config's content,
not on the array, so an inline literal rebuilt every render keeps what was typed into the form,
and a tightened rule rebuilds the schema without a remount. The full rules for what is keyed on
what are in [CLAUDE.md](CLAUDE.md).

Do not mix the two for one form: a config already produces the schema, and a second, hand-written
one beside it is two sources of truth for the same fields.

## Mantine

`@react-formkit/core/mantine` exports `mantineRenderers`, a registry that draws every control
type with a Mantine input except `phone`, which Mantine has no input for and which falls back to
the native control. Pass it to one form, as in the first example, or to a whole subtree:

```tsx
import '@mantine/core/styles.css'
import { MantineProvider } from '@mantine/core'
import { RendererProvider } from '@react-formkit/core'
import { mantineRenderers } from '@react-formkit/core/mantine'

<MantineProvider>
    <RendererProvider renderers={mantineRenderers}>
        <SignupForm />
    </RendererProvider>
</MantineProvider>
```

| Type | Mantine component |
|---|---|
| `text`, `email`, `url` | `TextInput` of that type |
| `date`, `time`, `datetime` | `TextInput` of type `date`, `time`, `datetime-local` |
| `numeric` | `NumberInput` |
| `textarea` | `Textarea` |
| `password` | `PasswordInput` |
| `select` | `Select` |
| `multiselect` | `MultiSelect` |
| `autocomplete` | `Autocomplete` |
| `multi-autocomplete` | `TagsInput` |
| `checkbox` | `Checkbox` |
| `checkbox-group` | `Checkbox.Group` |
| `radio` | `Radio.Group` |
| `switch` | `Switch` |
| a `group` entry | `Fieldset`, children in a `Stack`, or a `Group` for `layout: 'row'` |
| an `array` entry | a `Fieldset` of item `Fieldset`s, `Button`s to add and remove |

Each input is registered through `useController`, so what is typed reaches the payload, the
required asterisk is read from the schema, a schema error shows in the input's `error` slot and a
field's `description` in its `description` slot. The date and time inputs are the browser's own
pickers in a Mantine wrapper, so `@mantine/dates` and `dayjs` are not needed, and they submit the
browser's strings (`YYYY-MM-DD`, `HH:MM`, `YYYY-MM-DDTHH:MM`). Every renderer is also exported on
its own (`MantineTextRenderer`, `MantineSelectRenderer` and so on) for a registry of your own.

### Why this and not `@mantine/form`?

`@mantine/form` is Mantine's own form-state hook: you lay out each Mantine input by hand and
connect it with `form.getInputProps(...)`. If every form you build is hand-written and will only
ever be Mantine, it is the smaller choice.

react-formkit is for the other case. The fields are described as data, and that one description
yields the schema, the defaults, the required markers and the inputs. Mantine is one registry that
draws it; the native controls and your own renderers are others. State and validation stay on
React Hook Form and Zod whichever kit draws the inputs, so for a config form, moving to another kit
is a change of registry rather than a rewrite. The cost is the extra dependencies: React Hook Form,
Zod, and the two runtime packages above.

## Validation

### Ready-made validators

```tsx
import { required, email, minLength, url, phone } from '@react-formkit/core' // common
import { positive, between, integer, percentage } from '@react-formkit/core' // numbers
import { latinOnly, cyrillicOnly, digitsOnly } from '@react-formkit/core' // charset
import { personName, companyName } from '@react-formkit/core' // presets
```

Each one returns a Zod schema and reads its default message from the message map.

### Messages and translation

Every built-in message lives in one map. Replace it app-wide with `setMessages`, or per form with
the `messages` prop:

```tsx
import { setMessages } from '@react-formkit/core'

setMessages({
    required: 'Champ obligatoire',
    minLength: 'Au moins {min} caracteres',
})
```

Messages resolve when the schema is built, so a per-form `messages` prop reaches a schema the form
builds itself: pass `validationSchema` as a function, or use `SchemaForm`, which does that for a
config. A ready-made schema already carries its strings. Parameterised overrides can be templates
with named placeholders, so a JSON translation file works.

### Async checks

`asyncCheck` wraps a field schema in a debounced remote check, and `useIsAsyncValidating` reports
whether one field is waiting on it:

```tsx
import { Form, FormField, asyncCheck, required, useIsAsyncValidating } from '@react-formkit/core'
import { z } from 'zod'

// hoisted: the debounce lives in the closure the validator was built with
const schema = z.object({
    username: asyncCheck(required(), isUsernameFree, { delay: 300, message: 'That username is taken' }),
})

const UsernameField = () => {
    const waiting = useIsAsyncValidating('username')
    return (
        <>
            <FormField name="username" type="text" label="Username" />
            {waiting && <span>Checking...</span>}
        </>
    )
}

const SignupForm = () => (
    <Form validationSchema={schema} mode="onChange" onSubmit={console.log}>
        <UsernameField />
    </Form>
)
```

The check is never asked about an empty value, a verdict about a value the user has moved on from
cannot decide the current one, and a check that throws fails open, so a network blip leaves the
field submittable. Outside a form, parse through `withAsyncChecks(schema)`.

### Cross-field rules

Confirm-password, date ranges and "one of these is required" go through form-level validators:
the `formLevelValidators` prop on `BasicForm`, or `useFormLevelValidators` to refine a schema
yourself. Each gets the whole form object and a `path` to put its error on.

## Submitting

```tsx
import { SchemaForm } from '@react-formkit/core'

<SchemaForm
    config={orderConfig}
    onSubmit={createOrder}
    onSuccess={(order) => navigate(`/orders/${order.id}`)}
    successContent={<p>Thanks - your order is on its way.</p>}
    loadingOverlay
/>
```

- `loadingOverlay` (on `BasicForm` and `SchemaForm`) blocks the form while the handler runs: it
  paints above the form, takes it out of pointer events, and holds keyboard focus until it closes,
  when focus returns to the control that had it.
- `onSuccess(result, data)` runs once `onSubmit` has resolved, with whatever it returned.
- `successContent` takes the form's place after a successful submit; `keepFormOnSuccess` keeps the
  form and shows it alongside.

Neither side runs when the schema rejects the form or the handler throws.

## Groups, repeated groups and conditional fields

```tsx
const config: FormConfig = [
    { name: 'hasAddress', type: 'checkbox', label: 'Ship to an address' },
    {
        name: 'address',
        type: 'group',
        label: 'Address',
        layout: 'row',
        showWhen: { field: 'hasAddress', is: true },
        fields: [
            { name: 'city', type: 'text', label: 'City', validation: ['required'] },
            { name: 'postcode', type: 'text', label: 'Postcode' },
        ],
    },
    {
        name: 'contacts',
        type: 'array',
        label: 'Contacts',
        itemLabel: 'Contact',
        addLabel: 'Add contact',
        fields: [
            { name: 'name', type: 'text', label: 'Name', validation: ['required'] },
            { name: 'email', type: 'email', label: 'Email' },
        ],
    },
]
// submits { hasAddress, address: { city, postcode }, contacts: [{ name, email }, ...] }
```

- A `group` holds its fields as one object value and renders as a `<fieldset>`; errors land on the
  child's own path (`address.city`).
- An `array` repeats its fields once per item, with add and remove controls drawn for you; a new
  item starts from each field's default.
- `showWhen` (`is`, `isNot` or a `test` predicate) shows a field, group or array only while a
  sibling matches. A hidden entry is not validated and is left out of the submitted values, so a
  required field in a collapsed branch cannot block submit.

JSX forms have the same three pieces: `CompositeField`, `FormFieldArray` (a render prop handing you
each row's path, `remove`, `moveUp` and `moveDown`, with `append` in its `actions` slot) and
`ConditionalField`, where clearing a hidden branch's values is opt-in through `clear`.

## Your own components

A registry is a `fallback` plus an optional `byType` map, and lists only the types it takes over:

```tsx
import {
    FormField,
    NativeFieldRenderer,
    RendererProvider,
    type FieldRenderer,
    type FieldRendererRegistry,
} from '@react-formkit/core'

const BoxedText: FieldRenderer = ({ field, required }) => (
    <div className="boxed">
        <FormField name={field.name} type={field.type} label={field.label} required={required} />
    </div>
)

const renderers: FieldRendererRegistry = {
    fallback: NativeFieldRenderer,
    byType: { text: BoxedText },
}

<RendererProvider renderers={renderers}>
    <SignupForm />
</RendererProvider>
```

A renderer has to register its field, by wrapping `FormField` or calling `useController`, or what
is typed never reaches the payload. `showWhen` is applied outside the renderer, so a renderer gets
conditional visibility for free. A nested provider replaces the registry above it rather than
merging with it. Groups and arrays have their own registry entries (`group`, `array`, `arrayItem`).

[docs/renderers.md](docs/renderers.md) builds a full renderer set for another component kit.

## Controls

| Type | Component | Notes |
|---|---|---|
| `text` | `TextInput` | |
| `numeric` | `NumericInput` | empty value handled |
| `textarea` | `TextareaInput` | |
| `select` | `SelectInput` | typed options |
| `checkbox` | `CheckboxInput` | boolean |
| `checkbox-group` | `CheckboxGroup` | array of option values |
| `radio` | `RadioGroup` | |
| `switch` | `SwitchInput` | boolean |
| `password` | `PasswordInput` | show/hide toggle |
| `email` | `EmailInput` | |
| `url` | `UrlInput` | |
| `date`, `time`, `datetime` | `DateInput`, `TimeInput`, `DateTimeInput` | browser pickers |
| `multiselect` | `MultiSelectInput` | react-select |
| `autocomplete` | `AutocompleteInput` | datalist suggestions |
| `multi-autocomplete` | `MultiAutocompleteInput` | tags, type + Enter |
| `phone` | `PhoneInput` | country code, react-phone-input-2 |

`select`, `multiselect`, `radio` and `checkbox-group` take `options`, each a plain value or a
`{ label, value }` pair.

## Theming

The native controls are styled through CSS custom properties, declared in
`@react-formkit/core/styles.css` (see [Install](#install)). Override them in any scope:

```css
:root {
    --fk-focus-color: #2b6cb0;
    --fk-border-color: #cbd5e0;
    --fk-focus-ring: rgba(43, 108, 176, 0.25);
    --fk-disabled-bg: #edf2f7;
    --fk-readonly-bg: #f7fafc;
    --fk-radius: 6px;
}
```

From code, `themeToCssVars` turns a `FormTheme` into a `style` object, leaving unset keys to the
enclosing scope; `defaultTheme` holds the defaults:

```tsx
import { Form, themeToCssVars, type FormTheme } from '@react-formkit/core'

const brand: FormTheme = { focusColor: '#2b6cb0', radius: '6px' }

<div style={themeToCssVars(brand)}>
    <Form onSubmit={onSubmit}>...</Form>
</div>
```

| `FormTheme` key | Custom property | Default |
|---|---|---|
| `borderColor` | `--fk-border-color` | `#dbdbdb` |
| `focusColor` | `--fk-focus-color` | `#485fc7` |
| `focusRing` | `--fk-focus-ring` | `rgba(72, 95, 199, 0.15)` |
| `disabledBg` | `--fk-disabled-bg` | `#f5f5f5` |
| `readonlyBg` | `--fk-readonly-bg` | `#fafafa` |
| `radius` | `--fk-radius` | `4px` |

There is no theme provider and no bundled dark mode: the variables cascade, so dark mode is the
same override under your own selector. The Mantine adapter never reads a `--fk-*` property; it is
themed through `MantineProvider`. Among the native controls, the checkbox, radio and
checkbox-group, the label and the field message do not read the variables yet.

## Known limitations

- `required` is not yet enforced across every field type, and non-required fields are not made
  optional.
- Async and cross-field rules are not part of the config schema: a config's `validation` list has
  no way to express `asyncCheck` or a form-level rule.
- A config `array` takes no rules of its own, so a minimum or maximum item count needs a
  hand-written schema.
- A changed `defaultValue` in a config updates the returned `defaults` but does not reseed a form
  that is already mounted, and duplicate field names in a config throw.
- A hidden `showWhen` field in a config is absent from the submitted values, whether it was never
  shown or shown and then hidden. A standalone `ConditionalField` drops only the names in `clear`,
  and only when its branch hides.
- The Mantine adapter covers every control type but `phone`, which renders through the native
  control. Any other component library means writing the renderers.
- The loading overlay is styled inline, `z-index: 10` included, so `.fk-form-loading-overlay` can
  add to it but cannot restyle what is set there.

## For coding agents and contributors

- [CLAUDE.md](CLAUDE.md): how to write application code with the library, the mistakes to avoid
  and the full behaviour notes. It ships in the package.
- [AGENTS.md](AGENTS.md): how to change the library - the checks that have to pass, where each kind
  of change belongs, and the rules not visible from the call site.
- [llms.txt](llms.txt): the short index of the API surface.
- [docs/agent-cost.md](docs/agent-cost.md): what a coding agent cost to build two small forms with
  the installed package, measured.

## Development

```bash
npm install
npm run dev        # playground
npm test           # vitest
npm run lint
npm run typecheck
npm run build      # library build, with type declarations for the root and /mantine entries
```

## Status

Version 0.3.0, pre-1.0: the API can still change between minor versions. MIT licensed.
