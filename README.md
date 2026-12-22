# Forest portfolio

A local portfolio website built around the original Blender jungle scene. Move the pointer gently around the clearing, then click the computer to enter the portfolio. On a phone, tap the computer. Tab to the computer and press Enter for keyboard access.

## Run

```powershell
npm install
npm run dev
```

Open **http://127.0.0.1:5173**. The development server refreshes automatically when files change.

## Edit your content

Edit on the website itself: open the computer, then **Start > Owner login…**. After logging on you can change About me, Contact and the résumé, and add, reorder or delete projects with pictures. **Publish** makes the changes visible to visitors right away; nothing needs to be redeployed. It works on a phone too.

Set the email and password once, and again whenever you want to change them. Run this in a terminal and type them there:

```powershell
npm run admin:setup
```

It works immediately and logs out every device. There is no "forgot password" email: run the command again.

Until something is published, visitors see the content in `src/content.js`. **After the first publish, the online copy is used and later edits to `src/content.js` do not show.** The file stays as the backup for when the server cannot be reached.

How it is stored: a free Cloudflare D1 database named `forest-portfolio` (`wrangler.jsonc`, `database.sql`) behind a small API (`functions/api/[[path]].js`). Pictures are shrunk to 1280 px wide in the browser; files can be up to 1.4 MB. The password never leaves your device: the browser turns it into a login key, and only a hash of that key is stored. Five wrong tries block that network for 15 minutes. If content is ever lost, D1 Time Travel can restore the last 7 days: `npx wrangler d1 time-travel info forest-portfolio`.

To try the editor without touching the live site, run `npm run admin:setup -- --local`, then `npm run dev:site`, and open http://localhost:8788. `npm run dev` serves the page without the API, so logging on does not work there.

- `src/style.css`: colors, typography, responsive layouts, and transitions.
- `src/main.js`: desktop folders, draggable windows, taskbar, focus management, and motion preference.
- `src/scene.js`: pointer interaction, WebGL scene panning, and computer hit detection.
- `public/scene/`: optimized desktop/mobile scene images, depth maps, hit masks, and camera metadata.
- `assets/`: editable Blender models, original renders, and model-generation scripts.

## How the scene works

This is a **rendered 2.5D scene**, using Blender color views and matching object masks. Hover pans the complete image to preserve object edges. It preserves the original lighting and weathering while allowing small, smooth camera-like movements. It is deliberately limited to a slight viewing shift; it is not a free-orbit 3D viewer. Clicking the rendered computer starts a 1.65-second camera move that swings into a straight-on view of the CRT, with the frame still visible. A projective CSS transform maps the interactive HTML desktop onto the rendered screen corners throughout the motion. The camera path uses sixteen optimized Blender views per layout, blended with projective alignment to keep the glass continuous. The compact phone desktop uses larger controls. Mouse movement produces bounded horizontal and vertical look-around motion at the front-facing pose, with smooth settling. Camera movement renders at display refresh rate; idle forest effects run at 30 fps.

The camera flight is drawn by the same WebGL canvas as the forest: seventeen matched renders are uploaded to the GPU in idle time after the page loads, then blended on the plane of the glass, so nothing is decoded during the zoom. The forest sound is generated in a worker for the same reason. Fireflies and butterflies run at up to 60 fps and the forest light behind them at 30. Everything pauses in hidden tabs, and ambient life rests while the portfolio is open. Effects are on by default, even when the operating system asks for reduced motion; Start > Motion turns them all off and the choice is remembered.

Projects, About me, Contact, and Recycle Bin open as windows inside the CRT. Windows support dragging, minimize, maximize, close, and taskbar restore. The bin is an empty simulated folder. Start contains Motion, Enable tilt, and Leave computer. Phone tilt is opt-in and calibrated to the first valid reading; sensor data stays in the browser. Permission denial, missing sensors, and a sensor timeout leave touch navigation usable. Rotation or resuming the tab recalibrates the neutral pose. Turning Motion off also disables tilt. Escape closes the front window, then exits the computer; the taskbar power button exits directly. Mouse users see a classic white arrow, and touch users see an arrow at their tap location. Reduced motion skips camera animation while preserving the useful zoomed pose.

## Build and checks

```powershell
npm run build
npm test
npm run test:site
node scripts/capture-desktop.mjs
```

`npm run test:site` checks the login, API and editor on a local copy with a throwaway database; `npm test` checks the scene and desktop. `dist/` is the deployable static website. Only optimized website assets go into the build; the Blender source files are not included. Tests expect the local dev server on port 5173 and Google Chrome to be installed. Browser screenshots are saved in `test-results/desktop-os/`.

To regenerate scene assets after editing the Blender scene:

```powershell
& 'T:\Blender\blender.exe' --background --factory-startup --python scripts/prepare_web_scene.py
node scripts/optimize-assets.mjs
& 'T:\Blender\blender.exe' --background --factory-startup --python scripts/render_dark.py
node scripts/optimize-dark.mjs
& 'T:\Blender\blender.exe' --background --factory-startup --python scripts/render_camera_path.py
node scripts/optimize-camera.mjs
```

The renderer uses the saved `assets/jungle-scene/jungle-pc.blend` and creates matched desktop/mobile imagery. The image optimizer retains source PNGs under `assets/jungle-scene/web-source/` and writes compact web assets to `public/scene/`.

A temporary Cloudflare preview serves the production dist folder while the local server and tunnel are running. Rebuild with npm run build to update that preview. No permanent domain is configured.



Browser verification includes both desktop and mobile layouts, front-facing geometry, mouse look on both axes, and simulated orientation events with granted and denied permission. Physical phone sensors have not been exercised by these automated checks.

## Phone rotation and retro desktop

The desktop uses a plain teal background, original pixel-grid icons, gray beveled controls, and blue title bars. Center branding is removed. The phone cursor appears only briefly at the actual tap location.

Portrait/landscape textures, camera views, metadata, and proportions are committed together once decoded. While replacement assets load, the current view retains its own aspect ratio. Camera transitions mount decoded image elements instead of changing the source of a visible element. ResizeObserver, visual viewport changes, and page restoration trigger layout measurement. Pointer and tilt movement use a critically damped response; the hidden forest shader is skipped while the desktop is fully open.

The rotation regression deliberately delays image downloads, then rotates during entry, reloads, leaves, and reopens. It reproduced the former aspect-ratio bug before the fix. Run it in WebKit with `npx playwright test -c playwright.webkit.config.js` after `npx playwright install webkit`. WebKit testing on Windows is not a physical iPhone test.


## Wider PC view and Explorer

The desktop forest lens is 36 mm and the final front-facing view leaves more room around the monitor (47% of the uncropped image width). All 17 desktop camera poses, the depth pass, and the interaction mask are rendered from matching cameras. The mobile camera remains as before. Screen flicker is mapped from the camera metadata instead of fixed UV bounds. Screen power follows camera progress, so it cannot appear early because of an unrelated timer.

Start → Motion can explicitly override an OS reduced-motion request. Without an explicit choice the site still respects the OS. A link with ?motion=on enables motion for the visitor, saves that choice, and removes the parameter so a later Motion off choice survives refresh.

Projects now opens an Explorer-style folder view with working Icons/Details controls, project folders, Back navigation, a preview thumbnail, and README/build notes. About me is styled as a text document. The desktop remains plain teal and has no central decoration.

The shared Pinterest preview (https://pin.it/2ifchZzbB) informed the gray controls and pixel-art direction. Only its public collage was accessible; no third-party GIF files were incorporated. The icons and forest are original project assets.

To reproduce the wider desktop rendering and publish its optimized assets:

```powershell
& 'T:\Blender\blender.exe' --background --factory-startup --python scripts/render_wider_desktop.py
node scripts/publish-wider.mjs
npm run build
```

The wider renderer closes a gap in the distant understory exposed by the lens. Original website camera assets are preserved in assets/jungle-scene/pre-wider-camera. Visual checks are under test-results/refinements; PC animation regression checks are in tests/pc-motion.spec.js.


Hover rendering uses a uniform, damped image-space pan. Depth-dependent pixel warping was removed because a single render cannot reveal occluded background; it produced folded UVs at foliage/computer edges. Hit testing, the keyboard target, glass flicker, and the first camera pose share the same displacement. The original depth assets remain available for future layered rendering, but are no longer downloaded by the runtime.


## Public hosting

Production: https://minh-thang-nguyen.pages.dev/

This Cloudflare Pages project uses direct uploads. The public website runs independently of this PC and its development server. Publish updates from this folder with:

```powershell
npm run deploy
```

If authentication expires, run `npx wrangler login` first. Credentials remain in Wrangler's user configuration, never in this project. Only `dist/` is published, including the public resume PDF; Blender sources and development files stay local. There is no automatic GitHub deployment configured. A custom domain can be attached later, and the canonical/share URLs should then be updated in `index.html`.


## App controls and audio

Contact uses framed address-book cards; About me keeps a raised resume button in its toolbar. Project details use an inset preview, property box, expandable build notes, and framed external actions when URLs are supplied in `src/content.js`.

The taskbar speaker button and Start > Sound share a persistent mute setting. Startup, app opening, closing/minimizing, links, and controls use short original Web Audio tones. Playback starts only after user interaction, pauses in hidden tabs, and respects saved mute. Forest ambience, startup effects, and interface sounds have separate gain buses. `node tests/audio-smoke.mjs` checks the generated master-output signal, touch interaction, mute persistence, and context lifecycle against the build on port 4175. Physical speaker/headphone output and iPhone playback still need device verification.


## Forest discovery revision

The idle CRT displays the name from `src/content.js`, aligned with the same homography as the desktop. A damped hover/focus glow uses the PC mask's green silhouette channel; red retains precise original hit testing. The outline excludes internal cracks and vents. No depth-dependent image warping is introduced.

`assets/jungle-scene/jungle-weathered.blend` preserves the original scene in a separate file, adding casing grime, fine surface pitting, upward-facing moss, foreground ferns, and cooler background haze/light. All 34 camera images and both hit masks are re-rendered together. The previous web assets are preserved in `assets/jungle-scene/pre-weathered-web/`.

Regenerate in order:

```powershell
& 'T:/Blender/blender.exe' --background --factory-startup --python scripts/enhance-forest.py
& 'T:/Blender/blender.exe' --background --factory-startup --python scripts/render-weathered.py
node scripts/publish-weathered.mjs
node scripts/prepare-sunlight.mjs --weathered
node scripts/prepare-hover-mask.mjs
npm run deploy
```

The sunlight grade uses lossless Blender PNG sources with `--weathered` to avoid amplifying intermediate compression artifacts. Forest audio now has varied synthetic bird phrases, harmonics, and distant replies. The corner speaker button unlocks audio before entering the PC; it shares mute with the taskbar and Start menu. Audio still requires an initial user gesture.


### Asymmetric aging

The material masks now use world-space dirt pockets instead of giving every casing part equal coverage. Staining is concentrated on the upper-right monitor corner and side, with a separate dirty area around the lower-left base. Cleaner exposed plastic remains across much of the front. Narrow runoff noise adds vertical water marks. Moss follows upward-facing surfaces inside those dirt pockets.

An original modeled vine climbs the right side and curls over the top, with an offshoot around the casing, differently sized leaves, soil caught at the base, and two dry leaves. These details leave the interactive glass clear. The previous evenly weathered model is preserved as `assets/jungle-scene/jungle-weathered-uniform.blend`. The generation/export commands above regenerate the current asymmetric version.
