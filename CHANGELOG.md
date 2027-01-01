# Changelog

Semua perubahan penting dicatat di file ini.

## [Unreleased]

### Ditambahkan

- Tahap 0: scaffold extension TypeScript, manifest, konfigurasi awal, dan smoke test.
- Tahap 1: core domain (model data per device, util tanggal, skor gabungan, agregasi aktivitas dan commit) dan storage JSON lokal per bulan.
- Tahap 2: pelacakan waktu coding dengan heartbeat, idle detection, deteksi fokus window, exclude patterns, status bar, dan command pause/resume.
- Tahap 3: pembaca commit dari git log (termasuk commit lewat terminal), deduplikasi SHA, dan watcher repository lewat `.git/logs/HEAD` plus polling SHA.
- Tahap 4: sidebar satu tab dengan heatmap kontribusi 365 hari, detail per hari saat cell diklik, kartu hari ini, streak, project teraktif minggu ini, commit terbaru, serta tombol pause, refresh, dan sync.
- Tahap 5: sync GitHub opsional ke private Gist dengan login VS Code, merge data antar-device per deviceId, push tertunda setelah perubahan lokal, dan opsi menyertakan pesan commit. Mode lokal tetap menjadi default.
