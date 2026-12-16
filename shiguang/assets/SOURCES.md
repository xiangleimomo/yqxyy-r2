# Visual asset provenance

## Reference artwork

The files under `reference/` are the public artwork explicitly selected from the visual reference at [ChartLife / Crestora](https://chartlife3.netlify.app/lion_1860/profile). These files retain the reference site's artwork; public availability does not establish a license or transfer ownership. No application JavaScript, private data, authentication material, or credentials were downloaded.

| Local file | Public source |
|---|---|
| `reference/profile-banner.png` | https://chartlife3.netlify.app/brand/profile-banner.png |
| `reference/profile-default.png` | https://chartlife3.netlify.app/brand/profile-default.png |
| `reference/story-folio.webp` | https://chartlife3.netlify.app/images/momentum-iii/story-folio-v2.webp |
| `reference/week-selector.webp` | https://chartlife3.netlify.app/images/momentum-ii/week-selector.webp |
| `reference/reflection.webp` | https://chartlife3.netlify.app/images/momentum-ii/weekly-reflection.webp |
| `reference/fitness-hero.webp` | https://chartlife3.netlify.app/fitness/tracker-fitness-hero-v2.webp |
| `reference/memory-empty.webp` | https://chartlife3.netlify.app/assets/empty-states/memory-empty-state.webp |
| `reference/travel-empty.webp` | https://chartlife3.netlify.app/assets/empty-states/passportcrestora-cinematic-v2.webp |
| `reference/film-empty.webp` | https://chartlife3.netlify.app/assets/empty-states/theatre-empty-state.webp |
| `reference/series-empty.webp` | https://chartlife3.netlify.app/assets/empty-states/couch-empty-state.webp |

`reference/manifest.json` records original URLs, dimensions, byte counts and SHA-256 hashes. The repeatable downloader validates every image by decoding it with Pillow, and stops retrying a failed URL after two requests.

## Offline globe land data

`land-points.json` is derived from Natural Earth's 1:110m land polygons:

- Source: https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_110m_land.geojson
- Dataset: https://www.naturalearthdata.com/downloads/110m-physical-vectors/110m-land/
- Terms: https://www.naturalearthdata.com/about/terms-of-use/ (public domain)
- Method: sample a 2-degree grid at odd-degree longitude/latitude centers, retain points inside Polygon/MultiPolygon shells and outside holes, and serialize as `{"step":2,"points":[[longitude,latitude],...]}`.

The full source GeoJSON is fetched in memory during preparation and is not shipped. Globe rendering can use these local points without a runtime map service or location request. This is a simplified visual land mask rather than a precise boundary dataset.

To reproduce from the project root, run `python scripts/download-reference-assets.py` (Python and Pillow required). Source revision changes can change the resulting hashes and samples; the manifest captures the fetched source hash for review.
