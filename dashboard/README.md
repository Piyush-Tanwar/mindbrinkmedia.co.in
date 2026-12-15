# AP Delimitation 2026 — dashboard

Static website: open `index.html` through any web server (it loads the files in `data/`).

## Publish on GitHub Pages
1. Create a new repository on github.com (for example `ap-delimitation`). It must be **public** on a free account.
2. Upload everything in this folder (`index.html`, `.nojekyll`, the `js` and `data` folders) — drag and drop on the repository page, or use git.
3. Repository **Settings → Pages → Build and deployment**: Source = *Deploy from a branch*, Branch = `main`, folder `/ (root)`. Save.
4. After a minute the site is live at `https://<your-username>.github.io/ap-delimitation/`.

## Update
Replace the files in `data/` (and `js/` if the page changed) and commit; Pages republishes automatically.

## View on your own computer
Double-clicking `index.html` will not load the data (browsers block it). Run `python -m http.server` in this folder and open http://localhost:8000.

Data: Census 2011 PCA, Delimitation Order 2008, LGD, SHRUG v2.2 (CC BY-NC-SA 4.0 — non-commercial use, give credit).
