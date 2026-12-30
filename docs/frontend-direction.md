# Text2Query interface

The [design system](../DESIGN.md) describes the typography, palette and component rules. The shared theme lives in [theme.css](../frontend/src/theme.css). Changes to the SQL editor’s syntax colours also need to reach both Monaco themes in [SqlEditor.jsx](../frontend/src/SqlEditor.jsx).

## Public pages

A visitor can edit a question and inspect the generated MySQL before creating an account. The playground uses the same demo catalog as the directory. Choosing a database moves focus back to the question. Keep the directory and account link available when the catalog is empty or the service is offline.

The orange computer is a Three.js scene built in [machine.js](../frontend/src/machine.js). Its pixel smile also appears on the SVG logo and favicon. The scene turns in response to pointer movement and stops rendering once it settles. Reduced motion skips the 3D import. The matching WebP render remains visible when WebGL is unavailable. Keep the 730:570 frame and camera framing in sync with the fallback.

The [creator signature](../frontend/src/CreatorSignature.jsx) sits just above the footer. A 2D canvas renders the portrait as amber dots inside the screen of the static computer. It draws once when the portrait loads. The screen position in [signature.css](../frontend/src/signature.css) follows the perspective of the machine render. The whole computer tilts on hover or press when motion is enabled. Keep the credit as selectable text.

## Workspace

Use the warm canvas for navigation and the white surface for editing. The question stays above the SQL, results and explanation views. Keep query execution explicit. The schema editor gets the full work area. On narrow screens the explorer and explanation open in dialogs.

Quick jump opens from the header or with Cmd+K on macOS and Ctrl+K on other platforms. It searches the current user's navigation links and loaded databases locally. Arrow keys move through matches, Enter follows the selected link or the first match from the search field, and Escape dismisses the dialog. Editors and form fields keep their own shortcuts.

## Verification

Run `npm run build` from the root. With the local services running, `npm run test:ui` exercises the public preview, accounts, database tools, charts and administration. It checks accessibility and overflow and stores browser captures in `.impeccable/review/`.
