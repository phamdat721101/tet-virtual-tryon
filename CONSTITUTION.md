# Constitution

## Tech stack and tooling

- Stack: TypeScript 5.8, React 19.3, Vite 6.4, Tailwind CSS v4.3, MediaPipe Tasks Vision 1.5, Vitest 2.1.
- Canonical verification commands: `npm run typecheck`, `npm test`, `npm run build`.
- Local WASM runtime copied into `public/wasm/` via `npm run sync:wasm`.

## Architectural invariants

- Keep vision inference, geometric pose fitting, mesh rasterization, and React UI cleanly decoupled under `src/engine/`, `src/data/`, and `src/components/`.
- Client-side privacy first: live webcam frames and uploaded photos never leave the browser unless the user explicitly invokes the opt-in Generative VTON API adapter with their own key.
- Data-model locations: `src/types/tryon.ts` (no backend database).

## Agentic contract

- Before ending, being interrupted, or switching tasks, append a structured handoff to `docs/state/active_session.md`.
- Read this constitution, the relevant feature brief, and the final handoff snapshot before starting work.
- Run `npm run typecheck && npm test && npm run build` before declaring a feature complete.

## Definition of done

- Feature acceptance criteria pass.
- All unit tests, typecheck, and production bundle build pass.
- The final handoff snapshot records outcome, verified commands, and next steps.
