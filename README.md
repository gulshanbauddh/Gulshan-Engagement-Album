# Gulshan Engagement Album — Photo & Video Gallery

A read-only, mobile-friendly engagement photo and video gallery designed for **Gulshan Bauddh & Kajal Bauddh** (26 December 2026, Shaurya Palace, Birdpur, Siddharth Nagar). It uses a two-tier loading strategy—lightweight local WebP thumbnails for fast infinite scrolling and on-demand high-resolution Google Drive loading—plus YouTube embeds for large ceremony videos so mobile devices and browsers do not freeze on 21–22 GB archives.

## Key Features

- **Infinite Scroll & Batch Loading:** Loads thumbnails in batches via `IntersectionObserver` (`BATCH_SIZE = 24`) instead of downloading hundreds of full-resolution photos on startup.
- **On-Demand Full HD Lightbox:** Clicking any thumbnail opens a fullscreen viewer with multi-step Google Drive fallback (`lh3.googleusercontent.com`, `drive.google.com/thumbnail`, and `drive.google.com/file/d/<id>/view`).
- **Gesture & Desktop Controls (Active Only When Open):**
  - **Mobile / Touch:** Two-finger pinch-to-zoom, two-finger pan (up/down/left/right), single-finger swipe to move between photos (when at `1x`), and double-tap zoom.
  - **Desktop / PC:** Mouse wheel zoom, click-and-drag pan (when zoomed), `ArrowLeft` / `ArrowRight` navigation, `Escape` to close, and toolbar zoom/fullscreen buttons.
- **Photos & Videos Tabs:** Dedicated **Photos** and **Videos** panels with a persistent header, footer, and link back to `index.html`.
- **Read-Only Archive:** No delete or admin controls are exposed in the UI.

## Project Structure

```text
GulshanEngagementAlbum/
├── gallery.html        # Gallery UI, tabs, infinite scroll, lightbox zoom/pan, YouTube embeds
├── photos.json         # Manifest mapping filenames, local thumbs, drive_id, and links
├── videos.json         # (Optional) List of YouTube video IDs and titles
├── thumbs/             # Generated lightweight WebP thumbnails (e.g., thumb_0001.webp)
├── drive_files.csv     # Exported Google Drive metadata (filename,file_id) — local workflow
├── merge_drive_ids.py  # Script to merge Google Drive IDs into photos.json — local workflow
└── README.md           # Documentation and reuse guide
```
How to Use This Project (For Someone Else / New Event)Follow these steps to reuse this gallery for your own photos and videos:Step 1: Prepare & Upload MediaUpload your original photos to a Google Drive folder and set sharing to Anyone with the link → Viewer.Upload large ceremony videos to YouTube as Unlisted (recommended over hosting multi-GB videos in Git).Step 2: Export Google Drive File IDs (drive_files.csv)Open Google Apps Script and create a new project.Paste the script below, replace YOUR_FOLDER_ID with your Drive folder ID, and run exportFolderCsv():JavaScriptfunction exportFolderCsv() {
  const folder = DriveApp.getFolderById('YOUR_FOLDER_ID');
  const files = folder.getFiles();
  const rows = ['filename,file_id'];
  while (files.hasNext()) {
    const f = files.next();
    const name = f.getName().replace(/"/g, '""');
    rows.push(`"${name}",${f.getId()}`);
  }
  const file = DriveApp.createFile('drive_files.csv', rows.join('\n'), MimeType.CSV);
  Logger.log(file.getUrl());
}
Download drive_files.csv and place it inside your project folder.Step 3: Generate Thumbnails & photos.jsonInstall Pillow:Bashpip install pillow
Create and run make_thumbs.py pointing SOURCE_DIR to your local photos folder:Pythonimport json
from pathlib import Path
from PIL import Image, ImageOps

SOURCE_DIR = Path(r"D:\Engagement_Photos")
THUMB_DIR = Path("thumbs")
THUMB_DIR.mkdir(parents=True, exist_ok=True)

EXTS = {".jpg", ".jpeg", ".png", ".webp"}
files = sorted(
    [p for p in SOURCE_DIR.rglob("*") if p.is_file() and p.suffix.lower() in EXTS]
)

manifest = []
for i, src_path in enumerate(files, start=1):
    thumb_name = f"thumb_{i:04d}.webp"
    thumb_path = THUMB_DIR / thumb_name
    try:
        with Image.open(src_path) as im:
            im = ImageOps.exif_transpose(im).convert("RGB")
            im.thumbnail((320, 320))
            im.save(thumb_path, "WEBP", quality=75)
    except Exception as e:
        print(f"Skip {src_path.name}: {e}")
        continue

    manifest.append({
        "id": i,
        "filename": src_path.name,
        "thumb": f"thumbs/{thumb_name}",
        "drive_id": "",
        "full": "",
        "view": ""
    })

Path("photos.json").write_text(
    json.dumps(manifest, ensure_ascii=False, indent=2),
    encoding="utf-8"
)
print(f"Done: {len(manifest)} thumbnails -> thumbs/, photos.json")
Run:Bashpython make_thumbs.py
Step 4: Merge Drive IDs into photos.jsonBashpython merge_drive_ids.py
Verify the output shows Missing: 0 (or the expected unmatched count).Step 5: Add Videos (videos.json)Create videos.json in the project root (or edit FALLBACK_VIDEOS inside gallery.html):[
  {
    "title": "Ceremony Highlights",
    "youtubeId": "YOUR_YOUTUBE_VIDEO_ID"
  }
]
Step 6: Test Locally (Do Not Use file://)Browsers block fetch("./photos.json") on file:// URLs. Serve the folder over HTTP:Bashpython -m http.server 8000
Open http://localhost:8000/gallery.html (or VS Code Live Server).Step 7: Deploy to GitHub PagesPush gallery.html, photos.json, thumbs/, and videos.json (if used) to your GitHub repository.Open Settings → Pages, select branch main and folder / (root), and save.Access the live gallery at https://<your-username>.github.io/<repo-name>/gallery.html.Troubleshooting & NotesBroken thumbnails on 127.0.0.1 / GitHub Pages: Confirm thumbs/ exists next to gallery.html and item.thumb in photos.json matches the actual filenames (e.g., thumbs/thumb_0001.webp).Full-res image fails to load in lightbox: Check that individual Drive files (not just the parent folder) are shared publicly as Viewer, and use the Download button to open the Drive file directly.Root URL behavior: Keep gallery.html as-is if index.html is your invitation card; rename/copy it to index.html only in a dedicated album-only repository.