---
name: Text2Query
description: A warm white SQL workspace with charcoal type and a sculptural orange computer.
colors:
  paper: "#faf9f5"
  chalk: "#fff"
  graphite: "#22221f"
  coal: "#191917"
  stone: "#62615c"
  line: "#e1dfd7"
  edge: "#c8c6bd"
  display: "#ec4b0a"
  rust: "#bc3805"
  peach: "#ff9868"
  tint: "#fff0e6"
  button-hot: "#cb4007"
  button-hot-hover: "#ae3304"
  ok: "#147055"
  warn: "#91500a"
  bad: "#b22a34"
typography:
  display:
    fontFamily: "Manrope Variable, sans-serif"
    fontSize: "clamp(3rem, 6.63vw, 6rem)"
    fontWeight: 800
    lineHeight: 1.035
    letterSpacing: "-0.04em"
  page-title:
    fontFamily: "Manrope Variable, sans-serif"
    fontSize: "clamp(1.65rem, 2.45vw, 2.1rem)"
    fontWeight: 790
    lineHeight: 1.22
    letterSpacing: "-0.035em"
  body:
    fontFamily: "Manrope Variable, sans-serif"
    fontSize: "0.91rem"
    fontWeight: 510
    lineHeight: 1.5
  button:
    fontFamily: "Manrope Variable, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 670
    lineHeight: 1.3
  preview-sql:
    fontFamily: "SFMono-Regular, Consolas, Menlo, monospace"
    fontSize: "0.92rem"
    lineHeight: "1.625rem"
  editor:
    fontFamily: "Menlo, monospace"
    fontSize: "14px"
    lineHeight: "23px"
rounded:
  field: "9px"
  button: "10px"
  question: "12px"
  panel: "16px"
  preview: "22px"
spacing:
  row: "9px"
  form: "18px"
  card: "22px"
  dashboard: "36px"
components:
  button:
    backgroundColor: "{colors.chalk}"
    textColor: "{colors.graphite}"
    typography: "{typography.button}"
    rounded: "{rounded.button}"
    padding: "9px 14px"
  button-primary:
    backgroundColor: "{colors.graphite}"
    textColor: "{colors.chalk}"
    rounded: "{rounded.button}"
    padding: "9px 14px"
  button-hot:
    backgroundColor: "{colors.button-hot}"
    textColor: "{colors.chalk}"
    rounded: "{rounded.button}"
    padding: "9px 14px"
  button-hot-hover:
    backgroundColor: "{colors.button-hot-hover}"
  button-run:
    backgroundColor: "{colors.tint}"
    textColor: "{colors.rust}"
    rounded: "{rounded.button}"
    padding: "9px 11px"
  question:
    backgroundColor: "{colors.paper}"
    rounded: "{rounded.question}"
    padding: "15px 43px 14px 16px"
  workspace-link:
    rounded: "{rounded.button}"
    padding: "12px 13px"
  card:
    backgroundColor: "{colors.chalk}"
    rounded: "{rounded.panel}"
    padding: "{spacing.card}"
  sql-preview:
    backgroundColor: "#212220"
    textColor: "#f6f5ef"
    typography: "{typography.preview-sql}"
  brand:
    textColor: "{colors.graphite}"
---

# Design System: Text2Query

## Overview

**Creative North Star: "The Orange Query Machine"**

A small orange computer greets visitors with a pixel smile. Its moulded case, floating keys and soft contact shadows give the public pages their depth. The same face fits inside the navigation mark.

In the workspace, let the question and its SQL occupy the centre. Carry the machine’s orange into the controls that generate a query and the text that identifies the current view.

**Key Characteristics**

- Warm white surfaces with fine stone dividers
- Heavy, tightly spaced headings and open monospace code
- Orange keycaps and a pixel smile

## Colors

### Primary

Use display orange on the large headline, rust on small interactive text and the darker button fill under white labels.

### Neutral

Use the semantic variables in `frontend/src/theme.css`. In light mode, `--soft` is paper, `--bg` is chalk, `--ink` is graphite and `--muted` is stone. In dark mode, coal surrounds slightly lighter panels and peach replaces rust. Keep `--line` for separators and `--edge` for field outlines.

Success, stale SQL and errors use `--ok`, `--warn` and `--bad` with explanatory text. Chart series have their own palette.

## Typography

Use Manrope Variable for the interface. The two-line display drops to `clamp(2.7rem, 13.9vw, 4.75rem)` at 740px. Public section headings use weight 790. Studio headings top out at 1.56rem to leave room for pane controls.

Use the preview stack for SQL and schema types. Monaco uses Menlo with wrapping. Keep tabular numerals in tables, totals and editor metadata.

## Layout

- Public pages centre an 86% measure capped at 1200px. The hero splits 49/51 and the playground splits evenly. At 960px navigation condenses. At 740px both grids stack, with the question above its SQL.
- Workspace pages centre a 91% measure capped at 1120px. The 246px sidebar collapses to 70px and becomes a drawer at 820px. Use row spacing within controls, form spacing between fields and dashboard spacing between sections.
- Studio side panes use `clamp(221px, 18vw, 312px)`. Explanation moves to a dialog at 1210px and Explorer at 940px. When the centre pane reaches 570px, the four view buttons share the width equally.

## Elevation & Depth

Use the inset lower edge of `--key-shadow` on filled buttons and pressed view controls. Schema nodes use `--lift`. The split preview casts one soft shadow around both halves. Keep workspace cards flat and separate rows with a single line.

## Shapes

Round the outside of grouped controls and panels. Keep adjoining preview edges square. The preview takes the panel radius when stacked. Studio panes run flush to the screen edges at 740px.

## Components

- **Query machine.** Keep the 730:570 frame and fading dot grid. Show `/machine.webp` until the canvas paints, on WebGL failure and for reduced motion. The computer blinks once, tracks the pointer and settles. Use `/mark.svg` at navigation size.
- **Actions.** Use hot orange for Generate SQL and charcoal for actions such as Create database. Run query has a tinted background that fills on hover. Buttons move down 1px when pressed. Disabled buttons keep their label at 55% opacity.
- **Inputs.** Pair each label with its field. Leave space for the clear button in the question field. On focus, use an accent border and a 3px halo at 15% opacity. Links and buttons use a 3px focus outline with 2px offset.
- **SQL preview.** Keep the output pane dark in both themes. Reserve seven lines for code, loading or feedback. Keep line numbers out of copied text.
- **Navigation and data.** Show the active workspace link in peach on deep brown. Use accessible names when icons stand alone. Keep headers sticky and wide tables scrollable inside their panel.

## Do's and Don'ts

### Do

- **Do** keep Generate SQL and Run query separate so people can review the statement.
- **Do** preserve a still version of the machine for reduced motion.

### Don't

- **Don't** apply the public display scale to editor headings.
- **Don't** give every database row a separate shadow or rounded frame.
