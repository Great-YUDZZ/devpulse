# Changelog

Semua perubahan penting dicatat di file ini.

## [Unreleased]

### Ditambahkan

- Tahap 0: scaffold extension TypeScript, manifest, konfigurasi awal, dan smoke test.
- Tahap 1: core domain (model data per device, util tanggal, skor gabungan, agregasi aktivitas dan commit) dan storage JSON lokal per bulan.
- Tahap 2: pelacakan waktu coding dengan heartbeat, idle detection, deteksi fokus window, exclude patterns, status bar, dan command pause/resume.
- Tahap 3: pembaca commit dari git log (termasuk commit lewat terminal), deduplikasi SHA, dan watcher repository lewat `.git/logs/HEAD` plus polling SHA.
