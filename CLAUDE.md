# inquiredu.org

Sean Beaverson's creative portfolio and its private editor, the Studio (`/admin/`). Plain HTML, CSS and JavaScript modules, with no build step and no packages to install. This repository is public, and Pages serves its files, including this one. Keep private catalog details, keys and unpublished drafts out of it.

## Two separate deployments

- **The site and Studio pages** go live on GitHub Pages when `main` changes. Merging is publishing.
- **The login and AI Worker** (`auth/`) runs on Cloudflare. Merging does not deploy it. When a change touches `auth/`, say in the pull request that the Worker still needs a deploy.

Sean decides when to merge and when to deploy.

## Content belongs to the Studio

Sean edits content in the Studio, and hourly jobs refresh the feeds. Both commit straight to `main`, so fetch it before you start and never force-push it.

Leave these files to the tools that write them. A hand edit can be overwritten by the next save or refresh:

- `projects.json`, rebuilt from the private catalog
- `content.json`, `slides.json` and `assets/slides/`, published from the Studio
- `feeds/medium.json` and `feeds/youtube.json`, refreshed hourly

`feeds/tape-inserts.json` is the exception: it is a dated snapshot updated by hand.

## Before opening a pull request

1. Run `node --test tests/*.test.mjs`. The same command runs on every pull request. It needs no keys and no network.
2. If you changed a script or stylesheet, update its `?v=` number everywhere it is loaded: `index.html`, `admin/index.html` and every module that imports it. Otherwise returning visitors can keep the old file.
3. For anything visible, look at it at phone and laptop widths. Preview with `python3 -m http.server 8082 --bind 127.0.0.1`. Open `/admin/?preview=1` for the Studio with publishing turned off.
4. Check that it works by keyboard and with reduced motion, and that no music or video plays by itself.

## Read when you need it

- `docs/MAINTENANCE.md`: before changing the cassette deck, photographs, television, feeds or Worker, and when something breaks. It maps each feature to its files.
- `docs/STUDIO-GUIDE.md`: before changing how the Studio behaves for Sean.
- `auth/README.md`: before changing login, permissions or AI.
