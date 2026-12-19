# Licence texts kept in the repo

Licence texts of code the app ships that has no package in `node_modules`, read by [`../thirdPartyLicenses.js`](../thirdPartyLicenses.js) into `third-party-licenses.txt` (#81). Each text is copied unchanged from the source the shipped build was made from.

Compiled into the text reader engine, `tesseract.js-core` 7.0.0 (its `third_party/` submodules at tag `v7.0.0`):

| File | Source |
| --- | --- |
| `leptonica.txt` | `leptonica-license.txt` of DanBloomberg/leptonica at `4af068b` |
| `libjpeg.txt` | Title and LEGAL ISSUES of `README` of LuaDist/libjpeg at `6c0fcb8` (release 9a) |
| `libpng.txt` | `LICENSE` of glennrp/libpng at `a37d483` |
| `libtiff.txt` | `COPYRIGHT` of libtiff/libtiff (GitLab) at `b51bb15` |
| `libwebp.txt` | `COPYING` and `PATENTS` of webmproject/libwebp at `20ef03e` |
| `giflib.txt` | `COPYING` of mirrorer/giflib at `fa37672` |
| `zlib.txt` | Copyright notice of `README` of madler/zlib at `21767c6` (1.2.12) |
| `openlibm.txt` | `LICENSE.md` of JuliaMath/openlibm at `ae2d916` (Markdown heading marks removed) |

Bundled by webpack into `tesseract.js` 7.0.0 `dist/worker.min.js` (listed in its `worker.min.js.LICENSE.txt`):

| File | Source |
| --- | --- |
| `buffer.txt` | `LICENSE` of feross/buffer (6.x) |
| `ieee754.txt` | `LICENSE` of feross/ieee754 |
| `base64-js.txt` | `LICENSE` of beatgammit/base64-js |

When `tesseract.js` or `tesseract.js-core` is updated, the build stops until `CHECKED_PREBUILT` in `thirdPartyLicenses.js` is updated: check the new version's submodules and `worker.min.js.LICENSE.txt` and refresh these texts first.
