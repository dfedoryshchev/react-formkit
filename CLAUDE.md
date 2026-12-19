# CLAUDE.md

Guidance for coding agents writing application code that *uses* react-formkit.

If you are changing the library itself rather than consuming it, read `AGENTS.md` instead.
`llms.txt` is the short index of the API surface.

## Pick the right entry point first

There are two ways to build a form and they share one runtime. Choosing wrong is the most
common way generated code ends up fighting the library.

**Write JSX when the form is known at authoring time.** Declare a Zod schema, pass it to
`Form`, and list `FormField` children.

```tsx
import { Form, FormField } from '@react-formkit/core'
import { z } from 'zod'

const schema = z.object({
    name: z.string().min(2),
    email: z.string().email(),
})

<Form validationSchema={schema} onSubmit={onSubmit}>
    <FormField name="name" type="text" label="Name" />
    <FormField name="email" type="email" label="Email" />
</Form>
```

**Write a config when the form comes from data** - a CMS, an API response, a feature flag, or
anything else that decides the fields at runtime.

```tsx
import { Form, useFormFromConfig, ConfigFields, type FormConfig } from '@react-formkit/core'

const config: FormConfig = [
    { name: 'fullName', type: 'text', label: 'Full name', validation: ['required'] },
    { name: 'age', type: 'numeric', label: 'Age', validation: [{ rule: 'min', value: 18 }] },
]

function SignupForm() {
    const { defaults, fields, schema } = useFormFromConfig(config)
    return (
        <Form defaultValues={defaults} validationSchema={schema} onSubmit={onSubmit}>
            <ConfigFields config={fields} />
        </Form>
    )
}
```

When nothing goes between the hook and the fields, `SchemaForm` is the same form in one element,
with `Form`'s submit button:

```tsx
import { SchemaForm } from '@react-formkit/core'

<SchemaForm config={config} onSubmit={onSubmit} buttonLabel="Sign up" />
```

It takes `renderers` (scoped to its fields, as on `ConfigFields`), `messages`, `mode`, `onSuccess`,
`successContent`, `keepFormOnSuccess`, `loadingOverlay` and `resetOnSubmit`, and renders children
after the fields and before the button. **Reach for it when a config form needs per-form
`messages`**: it hands the form a schema builder, so the overrides reach the config's rules, while
a schema from `useFormFromConfig` passed to `Form` is already built and keeps the app-wide strings.

Do not mix the two for one form. A config already produces the schema; handing `Form` a
separate hand-written schema alongside `ConfigFields` means two sources of truth for the same
fields.

`Form` includes a loading-aware submit button. Use `BasicForm` when you supply your own submit
control; it is the same pipeline without the button.

## What the form does while it submits, and once it has

Both sides of a submit are props, on `Form` and on `BasicForm` alike:

```tsx
<Form
    onSubmit={createOrder}
    onSuccess={(order, values) => track('order-created', order.id, values.email)}
    successContent={<p>Thanks - your order is on its way.</p>}
    loadingOverlay
>
    <FormField name="email" type="email" label="Email" />
</Form>
```

- `loadingOverlay` blocks the form while the handler is in flight. It paints above the form's
  own positioned content, takes the form out of pointer events, and holds keyboard focus until
  it closes, when focus returns to the control that had it.
- `onSuccess(result, data)` runs once `onSubmit` has resolved. `result` is whatever `onSubmit`
  returned, so an API response reaches the next step without a second source of truth for it.
- `successContent` renders once a submit has succeeded, in place of the form. Add
  `keepFormOnSuccess` to keep the form and put the content beside it.

**Neither side runs on a failed submit.** A schema error never reaches `onSubmit`, and a handler
that throws leaves both untouched. So do not wrap the body of `onSubmit` in a `try/catch` that
swallows the error - that is the one way to make `successContent` announce something that did
not happen.

**The success content is not a permanent state.** It shows from the submit that succeeded until
the next submit is in flight, and returns when that one succeeds. A form that leaves the page on
success should navigate from `onSuccess` rather than rely on the content staying put.

## Mistakes to avoid

**Do not write a `showWhen.test` predicate inline in a config.** `useFormFromConfig` memoises
the defaults and the schema on the config's content, not on the array: the schema on each
field's `name`, `type`, `validation` and `showWhen`, the defaults on `name`, `type` and
`defaultValue`. An inline array literal with unchanged content returns the same defaults and
schema, and a changed rule, message, pattern, condition or default rebuilds the one value that
reads it - no new `key` needed. A function is compared by identity, so an arrow written inline
is a new function every render and rebuilds the schema every render:

```tsx
// rebuilt every render
{ name: 'street', type: 'text', showWhen: { field: 'zip', test: (v) => v !== '' } }

// stable: declared outside the component, or memoised
const hasZip = (v: unknown) => v !== ''
{ name: 'street', type: 'text', showWhen: { field: 'zip', test: hasZip } }
```

A new `defaultValue` reaches the returned `defaults`, not the values of a form that is already
mounted. `label`, `placeholder`, `description`, `options`, `disabled` and `readOnly` feed neither derived value - `fields` is
the array handed straight back, so those are read fresh every render.

**Do not repeat a field name in a config.** `useFormFromConfig` throws during render rather than
letting the later field last-win over the earlier one in both the defaults and the schema:

```
Error: useFormFromConfig: duplicate field name(s): email
```

De-duplicate a config assembled from more than one source before passing it in.

**Do not expect a React provider to change validation messages.** Validators run when the
schema is built, outside rendering, so by the time React renders, the strings are already inside
the Zod schema. Use the mechanisms below instead.

**Do not pass an already-built schema when you want per-form messages.** The `messages` prop
only affects a schema built inside the form, which is why `validationSchema` also accepts a
builder function. A ready-made schema already carries its strings. The schema `useFormFromConfig`
returns is one of those; for a config, use `SchemaForm`, which passes a builder for you.

**Do not hand-write a required message.** The required indicator is inferred from the schema by
`useIsFieldRequired`, and the message comes from the message map. Writing `'Required'` inline
gives you a string no override can reach and wording that does not match the library's own
default, which is `'This field is required'`.

**`select`, `multiselect`, `radio` and `checkbox-group` need `options`.** A select with no
options renders empty rather than erroring.

## Translating or changing messages

Every built-in message lives in one map. Three scopes, smallest first:

```tsx
import { setMessages, defaultMessages } from '@react-formkit/core'

// app-wide, once at startup. Pass nothing to restore the defaults.
setMessages({
    required: 'Champ obligatoire',
    minLength: 'Au moins {min} caracteres',
})
```

Parameterised messages (`minLength`, `maxLength`, `minValue`, `maxValue`, `between`) are
functions by default, because a translation needs to move the number inside the sentence. An
override may be either a function or a template with named placeholders, so a JSON translation
bundle - which cannot hold functions - still works. An unknown placeholder is left visible
rather than blanked, so a wrong key shows up instead of silently vanishing.

Per form, pass `messages`, and give `validationSchema` a **builder** so it is built inside the
override scope:

```tsx
<Form
    messages={{ required: 'Obligatoire' }}
    validationSchema={() => z.object({ name: z.string().min(1) })}
    onSubmit={onSubmit}
/>
```

## Conditional fields

In a config, `showWhen` renders a field only while a sibling matches, validates it only while
visible, and drops its value when it hides - so a required field in a collapsed branch can
neither block submit with an error nobody can see nor leave a stale value in the payload.

```tsx
{ name: 'street', type: 'text', label: 'Street', showWhen: { field: 'hasAddress', is: true } }
```

Conditions are `is`, `isNot`, or a `test` predicate.

Outside a config, wrap any subtree. Here clearing is **opt-in**, because a branch collapsed only
for space should keep what was typed into it:

```tsx
<ConditionalField when="hasAddress" is={true} clear="street">
    <FormField name="street" type="text" label="Street" />
</ConditionalField>
```

Making a hand-written schema conditional is yours to do; the automatic half applies to `showWhen`
in a config.

## Grouped fields in a config

A `group` entry holds its `fields` as one object value under its `name`, so an address submits as
`{ address: { city, postcode } }` and its errors land on `address.city`:

```tsx
{
    name: 'address',
    type: 'group',
    label: 'Address',
    description: 'Where the order is delivered',
    layout: 'row',
    fields: [
        { name: 'city', type: 'text', label: 'City', validation: ['required'] },
        { name: 'postcode', type: 'text', label: 'Postcode' },
    ],
}
```

**Give a child its key inside the group, not a dotted path.** `name: 'city'`, not
`name: 'address.city'`; the group supplies the prefix, and a renderer receives the full path as
`field.name`. A child's `showWhen.field` names a sibling inside the same group, the same way.
Names only have to be unique within one group.

The group renders as a `<fieldset>` with `label` as its legend and `description` as its accessible
description; `layout` is `'stack'` (default) or `'row'`. A `showWhen` on the group watches a
sibling **of the group**, and hides, skips validation for and drops the value of the whole group,
exactly as it does for one field.

For a JSX form, `CompositeField` is the same wrapper. It does not prefix names for you: build each
child's name from the `name` its render function receives, the way a `FormFieldArray` row does.

```tsx
<CompositeField name="stay" label="Stay" layout="row">
    {({ name }) => (
        <>
            <FormField name={`${name}.from`} type="date" label="From" />
            <FormField name={`${name}.to`} type="date" label="To" />
        </>
    )}
</CompositeField>
```

## Repeated fields

`FormFieldArray` repeats its children once per item in an array-valued field. It is a render
prop, and the row it hands you carries the path prefix:

```tsx
<FormFieldArray name="contacts" empty={<p>No contacts yet</p>}>
    {({ name, index }) => (
        <FormField name={`${name}.email`} type="email" label={`Email ${index + 1}`} />
    )}
</FormFieldArray>
```

**Build the field name from `row.name`, not from the index.** `` `${name}.email` `` and
`` `contacts.${index}.email` `` agree today and stop agreeing the moment the array is nested or
renamed, and a name that is one character off registers a second field rather than failing.

Rows are keyed by react-hook-form's row id rather than the index, so reordering moves a row
instead of retyping two of them. Errors arrive on the row's own path, and the required indicator
reads the schema through that path - a `min(1)` in the element schema marks the field in every
row.

### Adding, removing and reordering

The row also carries `remove`, `moveUp` and `moveDown`, and `isFirst` / `isLast` so it knows
which of the two moves to offer. `append` belongs to the array rather than to a row, so it comes
through the `actions` slot alongside `count`:

```tsx
<FormFieldArray
    name="contacts"
    empty={<p>No contacts yet</p>}
    actions={({ append, count }) => (
        <button type="button" onClick={() => append({ email: '' })}>
            {`Add contact (${count})`}
        </button>
    )}
>
    {({ name, remove, moveUp, moveDown, isFirst, isLast }) => (
        <>
            <FormField name={`${name}.email`} type="email" label="Email" />
            <button type="button" onClick={remove}>
                Remove
            </button>
            <button type="button" onClick={moveUp} disabled={isFirst}>
                Up
            </button>
            <button type="button" onClick={moveDown} disabled={isLast}>
                Down
            </button>
        </>
    )}
</FormFieldArray>
```

**Give every one of those buttons `type="button"`.** A bare `<button>` inside a form submits it,
so a remove control without the type removes the row and posts the form.

**`append` takes the value the new row starts as.** The component never sees the element schema,
so a blank row it invented would be a guess at a shape only you know.

**`actions` renders in the empty state too**, next to `empty` rather than instead of it. An add
control that appears only once a row exists leaves an emptied array with no way back into it.

A move past either end is refused rather than passed to react-hook-form, so `disabled` on those
buttons is presentation and not the guard.

### Repeated fields in a config

An `array` entry is a group repeated once per item, submitted as an array of objects under its
`name`. Do not reach for `FormFieldArray` inside a config form; the entry is the config spelling of
it:

```tsx
{
    name: 'contacts',
    type: 'array',
    label: 'Contacts',
    itemLabel: 'Contact',
    addLabel: 'Add contact',
    defaultValue: [{ name: 'Ada' }],
    fields: [
        { name: 'name', type: 'text', label: 'Name', validation: ['required'] },
        { name: 'email', type: 'email', label: 'Email' },
    ],
}
```

It submits `{ contacts: [{ name, email }, ...] }`, and an error lands on the item's own path,
`contacts.1.name`. Children follow the group rules: a key inside the item, not a dotted path, and a
child's `showWhen` watches a sibling in the same item. The entry's own `showWhen` hides, skips and
drops the whole array.

**The add control appends a blank item for you.** Unlike `FormFieldArray`, the config knows the item
shape, so a new item starts from each item field's default, and a `defaultValue` item that leaves a
field out gets that field's default too. `itemLabel` names each item's fieldset with its position
(`Contact 1`); `layout` lays out the fields inside one item; `addLabel` and `removeLabel` default to
`Add` and `Remove`.

`useIsAsyncValidating` resolves a row's path, so a row whose element schema carries an `asyncCheck`
gets its own pending indicator: call it with the row's own field name, built from `row.name` the
same way the field is.

## Rendering a config with your own components

`ConfigFields` resolves each field to a *renderer* before rendering it. A renderer is a component
taking `{ field, required }`; with none supplied the native one runs, which is the Field/Control
stack a JSX form already uses. Nothing about a config changes until you supply a registry.

A registry is a `fallback` plus an optional `byType`. `fallback` catches every type `byType` does
not name, so the lookup always resolves and a registry lists only what it takes over:

```tsx
import {
    ConfigFields,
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

Pass `renderers` to `ConfigFields` directly to scope it to one list instead; the prop wins over
the provider.

A config `group` goes to the registry's `group` entry, a `GroupRenderer` taking
`{ group, children }`: `group.name` is the full path and `children` are the group's fields, already
rendered through the same registry, so a group renderer draws the wrapper and places `children`
inside it. Without a `group` entry the native fieldset (`NativeGroupRenderer`) is used.

A config `array` goes to two entries. `array`, an `ArrayRenderer` taking
`{ array, children, append, count }`, draws the list: `children` are the items already rendered and
`append` adds a seeded item. `arrayItem`, an `ArrayItemRenderer` taking `{ array, item, children }`,
draws one item: `item` is the row (`name`, `index`, `remove`, `moveUp`, `moveDown`, `isFirst`,
`isLast`) and `children` its fields. Give every control either renders `type="button"`, for the
reason above. Without them `NativeArrayRenderer` and `NativeArrayItemRenderer` are used.

**Do not put `showWhen` handling inside a renderer.** `ConfigFields` owns the conditional wrapper,
so a renderer gets the show and hide, the clear-on-hide and the `required` flag for free. A
renderer that inspects `field.showWhen` itself ends up with two components deciding one field's
visibility.

**Do not expect a nested provider to layer onto the one above it.** It replaces it. An inner
registry without a `byType` sends every type to its own `fallback`, the outer `byType` types
included.

**A renderer still has to register the value.** The native one goes through `FormField`, which is
what connects a field to react-hook-form. A custom renderer that only paints markup gives you an
input the form never reads: the schema still carries that field and `defaultValues` still seeds
it, so it validates the default forever and nothing typed into it reaches the payload. Wrap
`FormField`, or call `useController` yourself.

### Mantine

For a Mantine app, import the registry from its own entry point rather than writing one:

```tsx
import { MantineProvider } from '@mantine/core'
import { RendererProvider } from '@react-formkit/core'
import { mantineRenderers } from '@react-formkit/core/mantine'

<MantineProvider>
    <RendererProvider renderers={mantineRenderers}>
        <SignupForm />
    </RendererProvider>
</MantineProvider>
```

It renders every control type with a Mantine component except `phone`, which Mantine has no input
for and which goes through `NativeFieldRenderer`, so a config with a phone field is expected to
look mixed. `select` and `radio` submit the chosen option's `value`, or `null` while nothing is
chosen; `multiselect` and `checkbox-group` submit an array of option values, `[]` while empty.
`autocomplete` and `multi-autocomplete` (a Mantine `TagsInput`) only suggest the options' labels
and submit free text - a string, or an array of tags - so do not expect an option `value` from
them. The number input submits a number, or `undefined` once emptied. The date, time and datetime
inputs are the browser's pickers, not `@mantine/dates`, and submit the browser's strings
(`YYYY-MM-DD`, `HH:MM`, `YYYY-MM-DDTHH:MM`), so do not install `@mantine/dates` or `dayjs` for
them and do not expect a `Date` in the payload. A config `group` renders as a Mantine `Fieldset`, its
children in a `Stack`, or a `Group` for `layout: 'row'`; a config `array` is a `Fieldset` of item
`Fieldset`s with Mantine `Button`s to add and remove. A field's
`description` lands in each input's Mantine `description` slot and a schema error in its `error`
slot, both read by the input; put help text there rather than in the `label`. A field's `readOnly`
locks the text-entry types (text, email, url, password, numeric, textarea, autocomplete, date, time,
datetime) here and on the native stack alike, and Mantine's `select`, `multiselect` and
`multi-autocomplete` too; checkbox, switch, radio and checkbox-group ignore it, so use `disabled` for
those. **Import it from
`@react-formkit/core/mantine`, never from the package root** - the root does not export it, which is
what keeps `@mantine/core` optional for apps that do not use it.

## Validation

Field rules come from the Zod schema. The library also exports ready-made validators:

- common: `required`, `requiredNumber`, `email`, `url`, `phone`, `minLength`, `maxLength`,
  `matchesRegex`
- number: `positive`, `nonNegative`, `notZero`, `integer`, `between`, `minValue`, `maxValue`,
  `percentage`
- charset: `latinOnly`, `cyrillicOnly`, `latinOrCyrillic`, `digitsOnly`, `alphanumeric`
- presets: `personName`, `companyName`

Cross-field rules (confirm-password, date ranges, "one of these is required") do not belong in a
per-field schema. Use `useFormLevelValidators`.

### Asking a server: `asyncCheck`

`asyncCheck(base, check, options)` wraps a field schema in a debounced remote check, the canonical
one being "is this username still free?"; `check` resolves `true` when the value is acceptable. A
debounce is only worth its delay under a `mode` that validates before submit, so pass one.

```tsx
import { Form, FormField, asyncCheck, required } from '@react-formkit/core'
import { z } from 'zod'

// module scope, not inside the component - see below
const schema = z.object({
    username: asyncCheck(required(), isUsernameFree, {
        delay: 300,
        message: 'That username is taken',
    }),
})

<Form validationSchema={schema} mode="onChange" onSubmit={onSubmit}>
    <FormField name="username" type="text" label="Username" />
</Form>
```

Six things to know before generating code around it:

**Hoist the schema.** The debounce lives in the closure the validator was built with, because
validators run outside React and there is no hook to hold it in. A schema rebuilt on every render
hands the field a fresh channel that has never seen a keystroke, so the window never elapses.

**The check never sees an empty value, or one the base schema rejects.** The base schema owns
those cases, and clearing the field also cancels a request that was already counting down.

**A verdict about a value the user has left cannot decide the current one.** Every parse waiting
on a window receives the verdict for the value that window ends on, whatever order the requests
come back in.

**A check that throws fails open.** A network blip leaves the field valid rather than
unsubmittable; the server is still the authority at submit.

**One request per value, not per parse.** Validation parses the whole schema, so editing any other
field runs this one's check too - but with an unchanged value that joins the wait already open
instead of starting a new window. Request volume tracks what the user typed into this field, not
how busy the rest of the form is.

**Outside `Form` and `BasicForm`, parse through `withAsyncChecks(schema)`.** The form applies it
for you; a schema parsed anywhere else without it never runs its remote checks.

```ts
import { withAsyncChecks } from '@react-formkit/core'

const result = await withAsyncChecks(schema).safeParseAsync(values)
```

`asyncCheck` applies to a hand-written schema. A config's `validation` list is data, and a remote
check is a function, so the config entry point has no way to express one yet.

### The pending indicator: `useIsAsyncValidating`

`useIsAsyncValidating(fieldName)` is true while that one field waits on its remote check, from the
keystroke that arms the window until the verdict lands. A burst of keystrokes is one wait, not one
per key, which is the indicator a debounced field should show.

```tsx
const waiting = useIsAsyncValidating('username')
```

It reads the wait out of the validator closure, for the same reason the closure holds the debounce.
The field is found through the form's schema, so the hook works anywhere inside `Form` or
`BasicForm` and returns false for a field with no `asyncCheck` on it.

**Do not reach for React Hook Form's per-field `isValidating` instead.** It answers a different
question under a resolver: the resolver parses the whole schema, so RHF marks the field whose event
started the parse rather than the fields that are waiting on a request, and on submit it marks every
mounted field whether it has a remote check or not.

**Methods after `asyncCheck` keep the indicator.** `.optional()`, `.refine()` and `.describe()` all
leave the pending channel reachable.

**Keep `.transform()` off a field that carries `asyncCheck`.** The check runs on the parsed value,
so behind a transform it is asked about the transformed value rather than what was typed, and not
asked at all once the transform changes the value's type.

## Styling

**Import the stylesheet once, at the app's entry point.** The package JavaScript does not pull it
in, so the native controls render unstyled without it:

```ts
import '@react-formkit/core/styles.css'
```

Styling is CSS custom properties, not component props. Override them in any scope:

```css
:root {
    --fk-focus-color: #485fc7;
    --fk-border-color: #dbdbdb;
    --fk-focus-ring: rgba(72, 95, 199, 0.15);
    --fk-disabled-bg: #f5f5f5;
    --fk-readonly-bg: #fafafa;
    --fk-radius: 4px;
}
```

From code, `themeToCssVars(theme)` turns a `FormTheme` (`borderColor`, `focusColor`, `focusRing`,
`disabledBg`, `readonlyBg`, `radius`, all optional strings) into a `style` object for a wrapper
element. It leaves unset keys out, so they keep the enclosing scope's value; `defaultTheme` holds
the defaults. There is no theme provider: the variables cascade, so put the `style` on whatever
element should scope them.

## Current limits, so you do not generate around them

- A config `array` takes no rules of its own, so a minimum or maximum item count is a
  hand-written-schema job.
- Async and cross-field rules are not part of the config schema; `asyncCheck` and
  `useFormLevelValidators` apply to a hand-written schema only.
- `required` is not enforced across every field type, and non-required fields are not made optional.
- A hidden `showWhen` field in a config is absent from the submitted values rather than present
  and empty, whether it was never shown or shown and then hidden. A standalone `ConditionalField`
  drops only the names in `clear`, and only when its branch hides.
- A changed `defaultValue` in a config updates the returned `defaults` but does not reseed a
  form that is already mounted, and duplicate names throw.
- `react-select` and `react-phone-input-2` are reached from the package root barrel, so both have
  to be installed even by an app that uses neither the multiselect nor the phone control.
- The Mantine adapter (`@react-formkit/core/mantine`) covers every control type but `phone`, which
  falls back to the native control. Any other component library means writing the renderers.
- The loading overlay's styling is inline, `z-index: 10` included, so a `.fk-form-loading-overlay`
  rule can add to it but cannot restyle what is already set there.
