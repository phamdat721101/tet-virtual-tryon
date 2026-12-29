# Virtual Try-On Clothes Studio (`tet-virtual-tryon`)

## System boundaries

- Client-side React 19 + TypeScript + Vite 6 + Tailwind CSS v4 virtual try-on web app styled directly after `https://picsart.com/virtual-try-on-clothes/`.
- Features the 2-column hero studio (Left showcase / AI result & Compare viewer, Right `"Try on an outfit"` drag-and-drop card with `Add file`, `Add a URL`, and studio models), floating bottom prompt & reference composer (`Ref`, `Inspire me`, prompt input, `Mode` / `Model` selector, and `Try On` button), outfit reference grid, and 4-step usage guide.
- Instant preview runs in-browser via `@mediapipe/tasks-vision` (`PoseLandmarker` + `ImageSegmenter` `selfie_multiclass_256x256`) using locally served WASM assets in `public/wasm/`.
- Generative AI try-on (`src/engine/vtonAdapter.ts`) supports free community HuggingFace IDM-VTON mirrors (`yisol-idm-vton.hf.space` with automatic failover to `nymbo-virtual-try-on.hf.space`) plus optional BYO-key `fal.ai` (`fal-fashn`, `fal-idm-vton`) kept in browser state only.
- No backend database or server-side secrets.

## Data models

- `src/types/tryon.ts`: `GarmentItem`, `GarmentAnchors`, `GarmentFitAdjustment`, `PinQuad`, `MeshGrid`, `TrackingTelemetry`, `VtonProviderConfig`.
- No database or external persistence layer.

## Tracer-bullet path

1. Live Mirror AR / Demo Model canvas initializes `PoseLandmarker` + `ImageSegmenter` with graceful fallback when camera is unavailable.
2. `PoseLandmarkSmoother` (One-Euro filter) + `computeTorsoQuad` (with virtual hip synthesis for half-body webcam framing) + `buildSubdividedMesh` warp the selected Tet garment at 30-60 FPS.
3. `drawMeshTriangles` rasterizes the warped texture onto Canvas2D, and multiclass segmentation composites hair + face skin cleanly above the collar.
4. Photo Studio mode supports webcam snapshots, uploaded user photos, draggable 4-corner mesh pins, custom garment upload with flood-fill background removal, Before/After comparison, and Tet 2027 greeting-card PNG export.

## Acceptance criteria

- `npm run typecheck`, `npm test`, and `npm run build` pass cleanly.
- Real-time tracking works with webcam and immediately on page load via built-in sample portraits/models without requiring camera permissions first.
- Supports layering both Tet clothing (`outfit` slot) and Tet accessories like eyewear/Non La/scarf (`accessory` slot).
