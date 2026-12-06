# Writing a renderer set for another component kit

A config form draws every entry through a renderer registry. The package ships two registries:
the native controls, which are the default, and `mantineRenderers` on
`@react-formkit/core/mantine`. Any other kit means writing a registry of your own, and this guide
walks through one from the first field to the last array button.

It assumes the [README](../README.md): "Install" for the packages, "Two ways to build a form" for
`useFormFromConfig`, `ConfigFields` and `SchemaForm`, and "Your own components" for the registry
shape (`fallback`, `byType`, `group`, `array`, `arrayItem`). The behaviour notes, such as nested
providers replacing each other, are in [CLAUDE.md](../CLAUDE.md) under "Rendering a config with
your own components".

The examples draw plain HTML elements where your kit's components go, so they compile without
naming a kit. Swap each `<input>`, `<select>` and `<fieldset>` for your kit's own.

## A field renderer that registers itself

A field renderer is a component that takes `{ field, required }`, where `field` is the config
entry with its full path as `field.name`. The README's example wraps `FormField`, which draws the
native control. A kit's own input is not a native control, so its renderer registers the value with
React Hook Form itself, through `useController`:

```tsx
import { useController, useFormContext } from 'react-hook-form'
import type { FieldRenderer } from '@react-formkit/core'

export const KitTextRenderer: FieldRenderer = ({ field }) => {
    const { control } = useFormContext()
    const {
        field: { name, value, onChange, onBlur, ref },
    } = useController({ name: field.name, control })

    return (
        <label>
            {field.label}
            <input
                ref={ref}
                name={name}
                type="text"
                value={value ?? ''}
                onChange={(e) => onChange(e.currentTarget.value)}
                onBlur={onBlur}
                placeholder={field.placeholder}
                disabled={field.disabled}
            />
        </label>
    )
}
```

- The form puts React Hook Form's context around its fields, so `useFormContext` finds it from
  any renderer.
- `useController` takes `field.name` as it arrives. Inside a group or an array it is already the
  full path (`address.city`, `contacts.0.email`), so never build the path yourself.
- `value ?? ''` keeps the input controlled before a default reaches it.
- Hand `onChange` the value, not the event, in the shape the form should submit: a string for a
  text input, `e.currentTarget.checked` for a checkbox, a number or `undefined` for a number input.
- Pass `ref` through, so a failed submit can focus the first invalid input.
- Leave `field.showWhen` alone. `ConfigFields` wraps the renderer in the conditional before it
  draws it, so showing, hiding and clearing all happen outside.

A choice input works the same way. `field.options` is a list of `{ label, value }` pairs, and what
goes to `onChange` is the option's `value`:

```tsx
export const KitSelectRenderer: FieldRenderer = ({ field }) => {
    const { control } = useFormContext()
    const {
        field: { name, value, onChange, onBlur, ref },
    } = useController({ name: field.name, control })

    return (
        <select
            ref={ref}
            name={name}
            value={value ?? ''}
            onChange={(e) => onChange(e.currentTarget.value === '' ? null : e.currentTarget.value)}
            onBlur={onBlur}
            disabled={field.disabled}
        >
            <option value="">{field.placeholder ?? 'Choose one'}</option>
            {(field.options ?? []).map((option) => (
                <option key={option.value} value={option.value}>
                    {option.label}
                </option>
            ))}
        </select>
    )
}
```

## The required marker, the error and the description

The first renderer registers the value and shows nothing else. Three things still have to reach
the screen, and a kit's input usually has a slot for each.

```tsx
import { useId } from 'react'
import { useController, useFormContext } from 'react-hook-form'
import { useIsFieldRequired, type FieldRenderer } from '@react-formkit/core'

export const KitTextRenderer: FieldRenderer = ({ field, required }) => {
    const { control } = useFormContext()
    const schemaRequired = useIsFieldRequired(field.name)
    const {
        field: { name, value, onChange, onBlur, ref },
        fieldState: { error },
    } = useController({ name: field.name, control })

    const id = useId()
    const descriptionId = `${id}-description`
    const errorId = `${id}-error`
    const isRequired = required ?? schemaRequired
    const describedBy = [field.description && descriptionId, error && errorId]
        .filter(Boolean)
        .join(' ')

    return (
        <div>
            <label htmlFor={id}>
                {field.label}
                {isRequired && <span aria-hidden="true"> *</span>}
            </label>
            <input
                id={id}
                ref={ref}
                name={name}
                type="text"
                value={value ?? ''}
                onChange={(e) => onChange(e.currentTarget.value)}
                onBlur={onBlur}
                placeholder={field.placeholder}
                disabled={field.disabled}
                aria-required={isRequired}
                aria-invalid={error ? true : undefined}
                aria-describedby={describedBy || undefined}
            />
            {field.description && <p id={descriptionId}>{field.description}</p>}
            {error?.message && (
                <p id={errorId} role="alert">
                    {error.message}
                </p>
            )}
        </div>
    )
}
```

**The required marker is `required ?? useIsFieldRequired(field.name)`, in that order.** For most
fields the `required` prop is `undefined`, and the marker comes from the form's schema. A field
behind a `showWhen`, or inside a group or array that has one, is the exception: its schema key is
lenient on purpose, so the schema cannot say whether the field is required, and `ConfigFields`
passes `required` from the config's `validation` list instead. Reading only the schema leaves those
fields unmarked; reading only the prop leaves every other field unmarked. Call the hook on every
render, not only when `required` is `undefined`, since it is a hook.

**The error is `fieldState.error?.message`.** It is already the final string: the message map,
`setMessages` and a form's `messages` prop are resolved when the schema is built, so the renderer
shows it as it is and never writes its own wording. It arrives on the field's own path, so an
error inside an array item lands on that item's input.

**The description is `field.description`.** Put it in the kit's description or help slot rather
than in the label, and point the input at it with `aria-describedby`, as above. With a kit whose
input takes `label`, `description`, `error` and a required flag as props, as Mantine's do, the
same three values go straight into those props and the kit wires the ids.

## Groups and arrays

A config `group` and a config `array` are drawn by their own registry entries. Their contracts are
in `src/config/renderer.types.ts`, and each one receives its children already rendered through the
same registry, so it draws only the wrapper.

```tsx
import type { ArrayItemRenderer, ArrayRenderer, GroupRenderer } from '@react-formkit/core'

export const KitGroupRenderer: GroupRenderer = ({ group, children }) => (
    <fieldset name={group.name}>
        {group.label && <legend>{group.label}</legend>}
        {group.description && <p>{group.description}</p>}
        <div className={group.layout === 'row' ? 'kit-row' : 'kit-stack'}>{children}</div>
    </fieldset>
)

export const KitArrayRenderer: ArrayRenderer = ({ array, children, append, count }) => (
    <fieldset name={array.name}>
        {array.label && <legend>{array.label}</legend>}
        {array.description && <p>{array.description}</p>}
        {count === 0 ? <p>Nothing added yet</p> : children}
        <button type="button" onClick={append}>
            {array.addLabel ?? 'Add'}
        </button>
    </fieldset>
)

export const KitArrayItemRenderer: ArrayItemRenderer = ({ array, item, children }) => (
    <fieldset name={item.name}>
        {array.itemLabel && <legend>{`${array.itemLabel} ${item.index + 1}`}</legend>}
        <div className={array.layout === 'row' ? 'kit-row' : 'kit-stack'}>{children}</div>
        <button type="button" onClick={item.moveUp} disabled={item.isFirst}>
            Up
        </button>
        <button type="button" onClick={item.moveDown} disabled={item.isLast}>
            Down
        </button>
        <button type="button" onClick={item.remove}>
            {array.removeLabel ?? 'Remove'}
        </button>
    </fieldset>
)
```

- **Group** (`{ group, children }`): `group.name` is the full path, and `label`, `description` and
  `layout` (`'stack'` or `'row'`) come from the config entry.
- **Array** (`{ array, children, append, count }`): `children` are the items, each already drawn
  by the item renderer. `append` takes no argument; it adds an item seeded from each item field's
  default. `count` is the number of items, for an empty state or a limit on the add control.
- **Array item** (`{ array, item, children }`): `item` is the row, with `name` (the item's path),
  `index`, `id`, `remove`, `moveUp`, `moveDown`, `isFirst` and `isLast`. The callbacks are bound to
  the row, so they take no index.
- Every button these draw needs `type="button"`. A bare button inside a form submits it.
- Item labels and button labels follow the config: `itemLabel` plus the position, and `addLabel` /
  `removeLabel` with `Add` and `Remove` as the defaults, the same as the native and Mantine ones.

A registry that leaves out `group`, `array` or `arrayItem` gets the native fieldsets for it, so
these three can come later than the field renderers.

## Putting the set together

```tsx
import { NativeFieldRenderer, type FieldRendererRegistry } from '@react-formkit/core'

export const kitRenderers: FieldRendererRegistry = {
    fallback: NativeFieldRenderer,
    byType: {
        text: KitTextRenderer,
        select: KitSelectRenderer,
    },
    group: KitGroupRenderer,
    array: KitArrayRenderer,
    arrayItem: KitArrayItemRenderer,
}
```

Every type not in `byType` goes to `fallback`. With `NativeFieldRenderer` there, a set can cover
one type at a time and the rest keep working; `mantineRenderers` does the same for `phone`. Use it
on one form or on a subtree:

```tsx
import { RendererProvider, SchemaForm } from '@react-formkit/core'

<SchemaForm config={config} renderers={kitRenderers} onSubmit={save} />

<RendererProvider renderers={kitRenderers}>
    <SchemaForm config={config} onSubmit={save} />
</RendererProvider>
```

## Changing one type on top of `mantineRenderers`

A nested `RendererProvider` replaces the registry above it rather than merging with it, so a
registry holding only your one renderer would send every other type to its own `fallback`. To
change one type and keep the rest, spread the existing registry and its `byType`:

```tsx
import type { FieldRendererRegistry } from '@react-formkit/core'
import { mantineRenderers } from '@react-formkit/core/mantine'

export const appRenderers: FieldRendererRegistry = {
    ...mantineRenderers,
    byType: {
        ...mantineRenderers.byType,
        text: KitTextRenderer,
    },
}
```

The spread keeps Mantine's `fallback`, `group`, `array` and `arrayItem`, and every other entry in
its `byType`. Each Mantine renderer is also exported on its own (`MantineTextRenderer`,
`MantineSelectRenderer` and so on), for a set that takes a few of them and none of the rest.

When the registry to extend is whatever a provider above already supplies, read it with
`useFieldRenderers` and spread that instead:

```tsx
import type { ReactNode } from 'react'
import { RendererProvider, useFieldRenderers } from '@react-formkit/core'

export const WithKitText = ({ children }: { children: ReactNode }) => {
    const outer = useFieldRenderers()
    return (
        <RendererProvider renderers={{ ...outer, byType: { ...outer.byType, text: KitTextRenderer } }}>
            {children}
        </RendererProvider>
    )
}
```
