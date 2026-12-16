# Augnes appearance

The public reader, the signed-in workspace and the local app use the same
[palette and materials](../../design/skins.ts) and [Appearance control](../../design/appearance.ts).
Light is the default, including with a dark OS preference or JavaScript disabled.
Use Light for introductions. A reader can choose Ink for a flat, dark page
or Blue for a slate work surface with raised sheets and recessed tools.

## Designing a screen

- Use `--canvas` behind the page, `--rail` for navigation, `--sheet` for a
  raised surface, `--well` for evidence and `--press` for the primary action.
  These may be gradients. Use `background`, and keep `--paper`, `--surface`,
  `--desk` and `--action` for solid colors. `--rise` and `--recess` supply
  depth in Blue. Let alignment and space separate ordinary groups.
- Read on paper with `--ink` and `--muted`. Inside a dark evidence area use
  `--desk-ink`, `--desk-muted` and `--desk-link`, even in Light. A primary
  action uses `--action-ink` on `--press`, with a small folded corner.
  Keep the fold clear of the label and focus outline.
- A persistent selection uses `--selected` on `--chosen` with a check,
  current marker or pressed state. Use `--trace` for temporary evidence
  inspection, `--success` for a confirmed result, `--warning-line` with
  `--warning` for a limitation and `--error` for failure. Keep the actual
  status and any recovery action in text. Distinguish a returned proposal
  from a decision. Preserve exact links, versions and source identifiers.
- Use `--line` for separators, `--control-line` for required control edges
  and `--focus` for keyboard focus. On anchor arrival mark the destination
  heading or cited row. Keep focus off the perimeter of long sections.
- Use the indigo wordmark on Light and the white wordmark on Ink and Blue,
  with a text alternative. `--heading` uses Sora, `--body` Geist and `--mono`
  IBM Plex Mono for numbers and technical IDs. Both apps serve the same
  unmodified local files. Keep each license with its font for distribution
  ([Sora](../../apps/web_planning/assets/fonts/sora-OFL.txt),
  [Geist](../../apps/web_planning/assets/fonts/geist-OFL.txt),
  [IBM Plex Mono](../../apps/web_planning/assets/fonts/ibm-plex-mono-OFL.txt)
  and local [Inter](../../app/fonts/Inter-OFL-1.1.txt)). Korean
  uses available system fonts including IBM Plex Sans KR where installed.
  Use relative sizes, allow labels and long identifiers to wrap, and keep
  the task and next action readable before optional detail.

## Interaction and navigation

- Group the task heading, prerequisites, action and result. Use a larger gap
  between tasks than between a control and its help. Reserve recessed surfaces
  for material being inspected and use an open layout for ordinary choices.
- Underline links inside prose. Use weight, a quiet hover background and
  a close arrow on standalone actions. Keep the last word and its arrow on
  one line. Only put an indicator at the far edge when the entire row opens.
  Preserve the full target and visible keyboard focus.
- Use one persistent cue alongside color. A radio button identifies the
  current **Light**, **Ink** or **Blue** choice. The focus ring follows the
  keyboard. A cited row has a pointer and matching interpretation. Keep
  inspection feedback distinct from a confirmed save.
- Name the destination and the effect. A file download is a request.
  Distinguish edits in the tab, a browser review, a prepared article and a
  confirmed project revision. Offer a separate check for uncertain results.
- Use **Augnes** for the home tab. Lead other titles with a short task or
  study label. Avoid exposing private names, prompts or notes. Use the
  [wedge icon](../../app/favicon.ico) at the site root and keep its 16px and
  32px representations legible on both light and dark tab strips.

## Integration and checks

The [web shell](../../apps/web_planning/src/workspace-style.ts) and
[local layout](../../app/layout.tsx) embed the same CSS without a runtime
dependency between applications. Keep layout rules in their surface.
The web reader pairs source and interpretation. The local workspace keeps
navigation, current work and project context visible together on wide screens.
At narrow widths give work priority and keep focused controls clear of fixed bars.

Mount the shared trigger outside work forms. Apply the allowlisted preference
on the root before first paint. A native dialog changes appearance in place.
Web and local store only a skin name, using separate origin-local browser keys.
A different address or profile has its own choice. There is no account, project
or export field. If storage fails the choice lasts on the current page.

On the web, use the [matching head and policy](../../apps/web_planning/src/web-appearance.ts).
Static readers allow the exact inline initializer by hash. Explore and
static studies also allow the exact [reading navigation](../../apps/web_planning/src/public-navigation.ts)
hash. Interactive pages load the corresponding versioned same-origin files.
Keep the route policy for other scripts
and hide the trigger when scripting is unavailable. Change the web
stylesheet URL when a cached copy would be incompatible with new markup.

Check all three choices with the same open draft and citation, on reload,
with unavailable storage, keyboard navigation, text enlarged to 200%, reduced
motion and forced colors. Check text against the actual background including
hover and gradient extremes. Target [WCAG 2.2 AA](https://www.w3.org/TR/WCAG22/),
with 4.5:1 for normal text and 3:1 for large text and essential visual control
boundaries. Prefer 44px touch areas. Keep no-script public reading functional.
