---
'@contentbit/studio': patch
---

Studio pins `@tanstack/react-start` 1.168.60, `@tanstack/react-router` 1.170.41 and `@tanstack/router-plugin` 1.168.42. That TanStack Start release fixes GHSA-qx66-fv34-fjm8, an unauthenticated reflected XSS in TanStack Start server-function responses. With 1.168.27, a fresh install of Studio ended with 6 critical findings from `npm audit`, all from that advisory. It now reports none.
