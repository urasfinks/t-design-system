# T Design System

## Direction

A quiet, coherent interface for web and Telegram Mini Apps. The component catalog
is a reading and comparison surface, not a marketing campaign. Preserve its
content, public `.tg-*` classes, three source palettes and Telegram integration.
The signature is the system itself: live components, clear examples, readable code.

## Foundations

- Use the platform system font; body text starts at 16 px. Secondary UI text is
  14 px, metadata and code at least 12 px. Headings use moderate weight and
  tracking no tighter than −0.03 em. Components generally inherit font size
  and weight. Catalog examples use `tg-text-*` and `tg-fw-*` utilities.
  Badges default to the same `--fs-sm` token as `tg-text-sm`. Labels inherit
  that size from the badge. Keep size utilities and inline styles off both.
- Spacing follows the existing 4 px scale. Rows, columns and grids share
  `--layout-gap` (normally 12 px) across both axes and nested layouts.
  [Verify spacing](docs/component-standard.md#расстояния-между-колонками)
  by changing each token independently and measuring the resulting gaps.
  Cards use `--card-padding` (normally 16 px), including sidebar cards.
  A `tg-field` uses `--field-gap` (normally 8 px) between its label, control
  and help text. Both tokens are defined on `:root` in the core token layer.
  Segments use `--option-gap` between choices.
  On desktop, catalog example panels normally use 24 px of padding and
  catalog sections have 64 px of separation.
- Cards use 16 px corners. Buttons and fields share 12 px corners; inset controls
  use 8 px. Pills are reserved for chips, badges and switches.
- Four input colors define each theme. Each family exposes three shared roles;
  components consume these twelve palette values. Desktop Dark uses source background
  #18212d. Desktop Dark and iOS Dark share accent #2fa6ff. Panel and muted colors
  follow the same formulas in all themes.
- Field borders are quiet at rest. Switches use their own filled track without
  an idle outline. Focus and invalid states remain distinct. Under
  `prefers-contrast: more`, field and switch boundaries use the stronger
  control-border role. Unchecked checkbox and radio controls use
  `--choice-border-color`, an alias of the shared action boundary; their muted
  fill distinguishes the empty indicator. Search
  placeholders use `--text-secondary` like every other field.
- Disabled controls share one `--disabled-opacity` token. Disabled text is exempt
  from WCAG contrast, but the reason for unavailability stays readable nearby.
- Numbers that are compared (amounts, quantities, totals) use `.tg-num` or
  `.tg-table__num`: tabular numerals aligned to the inline end.
- Flat cards use a border, not a shadow. Shadows distinguish floating overlays and genuinely layered or dragged surfaces.
  Selected segments and internal controls stay flat. Glass is an opt-in material demonstrated in
  the effects catalog, not the default surface.
- Touch controls keep a minimum 44 px target. Long labels wrap by default.
  [Single-line field labels](README.md#подпись-в-одну-строку) can keep the
  beginning or end of a path when space is limited. Hover requires
  hover capability. Keyboard focus stays visible; reduced motion removes movement.
  Compact actions keep their visible size; `.tg-action-slot` reserves each extended
  hit target in wrapping groups. Named `.tg-scroll-region` containers become Tab
  stops only while overflowing when the optional UI runtime is connected.
- Small labels over images share `media-surface.caption` with the existing overlay
  roles, including carousel captions, image-accordion labels and compare labels.
  Their text remains protected over white images. Full overlay cards keep their
  separate content composition; a small caption rule does not restyle card bodies.
- Motion uses the shared easing, 120 ms press feedback and 180 ms state changes.
  Avoid entrance choreography and scaling hidden content to zero. Movement uses
  `transform` and `opacity`; progress uses a rounded `clip-path` reveal without layout
  changes so its ends stay circular. The switch
  knob an inline-aware `translateX()`, the press wave `scale()`, fades use
  `--duration`/`--ease`. Press feedback finishes within 300 ms. Layers that
  appear (toast, snackbar, dialog) enter on `--duration-fade-in` and leave faster
  on `--duration-fade-out`. Hover needs `(hover: hover) and (pointer: fine)`.
  Reduced motion removes travel and scale but keeps a 120 ms fade on appearing
  layers. Keyboard commands (search on `/` or Cmd/Ctrl+K) open without animation.
- Error notices use a quiet tinted surface, a small semantic icon and primary
  text, without a red outline. Descriptions retain a clear recovery step.
  The material demo has a flat neutral backdrop; no decorative blue gradient.

## Optical spacing for short labels

Judge compact captions by the space between the visible letters and the surface.
Line height adds space across the line. Allow more padding along the text when
needed, especially for vertical labels. Use the family's spacing tokens and
verify both orientations against the [component standard](docs/component-standard.md#оптическое-выравнивание-подписей).

## Outline semantics for small elements

On small elements an outline means “you can act on this”. Panels — cards,
lists, tables, notices, fieldsets, disclosures — keep their own outline: it
separates content from the page and is outside this rule.

| Element | Information (no outline) | Action (outline, or fill when selected) |
| --- | --- | --- |
| Badge | `span.tg-badge` — a status or counter | `a.tg-badge[href]`, `button.tg-badge` — outline, 44 px target, focus |
| Filter | — | `button.tg-chip[aria-pressed]` — outline; pressed filters are filled |
| Avatar | `span.tg-avatar` — a picture of a person | `button.tg-avatar` / `a.tg-avatar` — outline; selected gets the accent ring |
| List row | `div.tg-list-item` — data, no hover | `a.tg-list-item[href]`, `button.tg-list-item` — full-width target, hover, focus, trailing chevron |
| Button | — | secondary and icon buttons are tonal: a quiet fill with the one action outline every clickable element shares (ALPHA .04 in every theme; stronger with `prefers-contrast: more`); primary and destructive are filled; ghost relies on text colour and context |

The action outline uses `--action-border-color`: ALPHA of the source text at
.04, shared by themes, as defined in `docs/color-system.md`. Panels use .08.
Under `prefers-contrast: more` action and choice boundaries use the stronger
control border. Do not infer a contrast ratio from an alpha coefficient.

A status is never made clickable by styling alone, and a filter is never styled
as a status. A full-width link row contains no nested links or buttons. The
selection state lives in ARIA (`aria-pressed`, `aria-checked`, `aria-current`),
not in colour alone.

## Catalog

The catalog page uses `--background-panel`. Every component preview stage uses
`--background-main` to show components against the future site's background.
Embedded screen examples keep `--background-main` as their page background.
Example blocks follow one order: `.example-panel > .example-body`, then
`p.example-rule`, then the `.example-code` disclosure labeled “Посмотреть HTML”.
The rule is one or two sentences of static text: when to use the component,
what to use instead, and why it looks the way it does (for example, why a status
has no outline). Every live `[data-example]` has a rule. Do not add metadata bars.
Running text (section intros and example rules) is 16 px (`--catalog-text`);
14 px is for navigation and metadata. Navigation group labels are not headings:
each group is `role="group"` named by its label, so the page's `h1` is the
first heading. Example forms carry `name`, `autocomplete` and, for e-mail,
`spellcheck="false"`; code is marked `translate="no"`.
Section headings use `.section-heading > div` containing `h2` and `p`, followed
by `code.class-tag`. Place controls outside this heading structure.

Use the library's tokens and component sizes. No miniature mock interface or
8–11 px labels. Remove decorative section numbers and eyebrows. Keep the sidebar
on desktop, with an explicit section menu on small screens. Use consistent SVG
icons. Preserve live demos, HTML disclosure, theme/accent selectors and downloads.

The catalog groups each component family in one place, from its simplest form to
variants, states and composed variants. Panels stay with panels, buttons with
buttons, and individual avatars with avatar groups. Mixed scenes appear only
after the family reference. The hierarchy is semantic cluster → family →
subsection → examples. Cluster labels are accessible group names; families use
h2 and subsections h3. The eight clusters, in page order, are “Основы”,
“Элементы и действия”, “Ввод и выбор”, “Панели и содержимое”, “Навигация”,
“Состояния и обратная связь”, “Сцены и экраны” and “Эффекты и интеграция”.
The overview explains this route and keeps the original “Всё на своих местах”
interface preview beside the introduction (below it on mobile). Other scenes
remain after the component families.
The searchable icon reference is the last section, after setup and integration.
A single standard-input overview follows buttons: native fields, textarea, select,
checkbox, radio, switch, range, number, password, date/time, color and file.
Specialized pickers, nested choices and range components follow this overview.
Section/heading `data-catalog-title`, `data-catalog-group` and
`data-catalog-parent` attributes own the navigation tree. The build generates
static sidebar and mobile navigation from this metadata, keeping both usable
without JavaScript. Families can expose nested subsection links; search and
active navigation cover both levels. Preserve old section and example anchors.
Overview table rows also expose minimal HTML with copying next to their stage
and rule. The outer disclosure retains the full example, labelled “Посмотреть HTML
всего примера”. Both levels use the initial live markup, without generated controls.
Every HTML viewer uses the public `tg-disclosure` with the existing
`tg-disclosure--embedded` variant, `tg-disclosure__trigger` and `tg-disclosure__content`.
Code viewers use `tg-disclosure--compact`, a borderless `tg-code-block` and a
separate copy-action row with a shared gap. One native details name group keeps
only one viewer open. The code is frozen before demo-specific enhancements.
Its chevron, hover, focus, motion and corners belong to TDS; catalog CSS only
positions the viewer and limits code scrolling. Copy controls use TDS utilities.
The preview composes public variants and utilities; `tg-list--plain` shares its
enclosing panel without another border or horizontal row padding. Catalog CSS
does not restyle its card, list rows or typography. The original avatar stack is
a preserved catalog illustration with optically centred labels and tests, not a
public component or a copyable example.
Global search is a native `dialog` opened by the “Поиск” button,
`/` or Cmd/Ctrl+K (never while typing in a field). It matches family and subsection titles,
`.tg-*` classes and `--*` tokens from explicit `data-search-*` metadata. Exact classes in
a family or subsection’s class tag rank first, followed by its modifiers and parts,
then titles and incidental uses; matching owners are
labelled “Компонент”. Empty searches preserve document order. Arrows
move, Enter navigates, Escape closes and focus returns to the opener. Search is
a progressive enhancement: without JavaScript every section and example stays
reachable. Catalog behavior lives in native ES modules: `catalog.js` only
composes `catalog-navigation.js`, `catalog-search.js`, `catalog-demos.js` and
`demo-code.js`. Examples remain static HTML. Deep links stay aligned while the
icon gallery loads, and stop correcting as soon as the reader scrolls.

## References and interpretation

Apple HIG: [Layout](https://developer.apple.com/design/human-interface-guidelines/layout),
[Materials](https://developer.apple.com/design/human-interface-guidelines/materials),
[Buttons](https://developer.apple.com/design/human-interface-guidelines/buttons),
[Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility).
Apply hierarchy, alignment, concentric geometry, restrained materials and accessible
interaction to the web. This is not a reproduction of Apple's native widgets.

The impeccable extraction/polish workflow, Emil's interaction detail, taste-skill's
restraint and screenshot critique, and ui-ux-pro-max's documentation/minimalism
guidance inform this pass. The existing product palette and platform font win over
generic palette/font suggestions and random art-direction draws.

## Verification

Build, unit tests, Chromium and WebKit interaction suites; computed contrast for
text and controls across all three themes and accent overrides; 320–1440 px
layouts, keyboard focus, reduced motion, long labels and 200% text. Review actual
screenshots before completion. Independent critics review visuals, accessibility
and CSS/API compatibility, followed by a reconciliation pass.


## Reference and icon direction

The user supplied a dark receipt-list reference from the original interface. Use its quiet
surface hierarchy, compact rows, soft separators and restrained accent as evidence,
not as a pixel-perfect target or a claim that the original is ideal. Preserve the
improvements to feedback, form states and accessibility already accepted.

Icons come from the pinned feather-icons npm dependency (v4.29.2, MIT).
The build exposes every icon as an individual SVG in dist/icons/. No combined
sprite is shipped; browsers request only the icons used on a page. The catalog
uses external SVG references with inherited currentColor rather than hand-redrawn glyphs;
24×24 geometry, stroke 2, round caps/joins, 16/20/24px roles. Feather is a web icon
choice, not an assertion that these are Apple's SF Symbols. Capsule action buttons
are available as explicit modifiers, alongside the current default geometry.

The second reference shows a detailed list inside a dark rounded section, with
item text and amounts on a shared row, quiet dashed separators, participant
avatars with rings and numeric overlays, compact capsule icon actions, totals
and a separate participant section. Treat these as composition evidence:

- Separate sections through surface and spacing, with restrained borders.
- Distinguish primary actions through the accent; keep supporting actions tonal.
- Keep names, quantities and amounts aligned; use tabular numerals for amounts.
- Let avatar rings express selection and badges carry quantities, without
  turning every status into a bright filled label.
- Keep touch targets generous even when visible icon controls look compact.

Informational badge labels, categories and statuses have no outline: use primary,
secondary or destructive modifiers. In badge compositions, an outline signals
interaction; use a semantic button/link for the actual action. The “Пространство”
label uses the neutral secondary modifier; “Новый проект” uses the accent primary
modifier. Both are borderless.
The base badge is borderless too; only a badge that is a link or button
(`a.tg-badge[href]`, `button.tg-badge`) gets an outline (see Outline semantics). Direct avatar
badge children retain a surface-separation border without a cast shadow. Quantity overlays use the secondary badge.
`tg-avatar--outlined` keeps the filled initials circle and a single neutral outer
2px ring across the existing padding gap, matching the source reference. Direct
initials inherit the surrounding font weight in this variant. Selection
strengthens this outer ring
(`--avatar-selection-ring-color`, defaulting to `--control-border-color`). Keyboard
focus remains separate. The default avatar still supports accent selection.

Avatar-group separation rings match their immediate background. Use
`tg-avatar-group--on-main`, `--on-panel` or `--on-muted` for the three background
roles, including both pictures/initials and the overflow counter. Catalog table
examples use `--on-panel`. The inherited `--avatar-group-ring` parameter remains
available for custom surfaces; the unmodified group falls back to `--ring-bg`.
These separation rings do not replace avatar selection borders or focus outlines.

These references guide generic components, not a copy of the receipt application
or a requirement to reproduce its data, business logic or every visual decision.

## Four-color palette

The normative color contract is [docs/color-system.md](docs/color-system.md).
All derivations use `src/tokens/_color-formulas.scss`: TONE in OKLCH with a signed
light/dark direction, PANEL elevation with a common floor, semantic MIX, and ALPHA.
Themes provide four source colors and inversion, and select the shared secondary
text weight calibrated for at least 4.5:1 contrast on panels and field backgrounds.
Panel and switch surfaces use shared formulas across themes.
Fields, switches and neutral control surfaces share the same derived role.
The complete component role inventory is [docs/color-consumers.json](docs/color-consumers.json).
Run `npm run check:colors` before completion and regenerate the inventory when consumers change.

## Core cascade contract

The core is editable. Source files are not frozen to a historical commit. Refactoring
must preserve the current visual language, public tg-* classes and behavior unless
the user explicitly requests a visual change. Visual regression tests compare rendered
styles and catalog pixels with the captured reference; they do not require source equality.

Tokens and themes own system values. Base owns typography inheritance, focus, visibility
and the shared control-state engine (components/control-states). Components own geometry
and expose state parameters; variants change parameters rather than duplicate hover paint
and transitions. Utilities remain the final presentation layer before native visibility.

Former extensions are part of their owners: buttons, forms, avatar and compositions.
components/extensions and components/control-hover remain compatibility entry points;
they do not append corrective styles after the component system.

The catalog markup, original preview, avatar stack, global accent and optional JS effects
are preserved. One root accent applies to all examples. Independent SCSS imports retain
their foundations. Existing palette roles, typography, radii and control sizes are unchanged.

## Decorative effects

Effects (`.tg-effect-*`, `data-tg-effect`, `.tg-effect-layer`) are the only place for
expression beyond the Operate mode, and they are always optional: one key button, card or
section per screen, never in working forms or Telegram Mini Apps by default. They use the
accent roles and the overlay text role as a neutral highlight, sit behind content so text
contrast does not change, animate only transform, opacity or a registered angle, stay still
on touch screens and with reduced motion, and switch off for disabled or busy hosts. Without
`effects.js` every host looks like the plain component.

## Catalog navigation tree

Families with children use a native details/summary row with a left chevron.
Each nested branch adds a logical indentation and a quiet vertical border.
The title toggles the branch; “Обзор раздела” inside it links to the family's
section. Every subsection retains its anchor, and deep links open all ancestors.
The mobile select remains available. No extra “Варианты” disclosure row is used.
