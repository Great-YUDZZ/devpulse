# DevPulse

Catat berapa lama kamu coding di VS Code, commit apa saja yang dibuat, dan perubahan apa yang terjadi, lalu tampilkan semuanya sebagai heatmap kontribusi ala GitHub di sidebar.

Status: dalam pengembangan bertahap. Lihat `CHANGELOG.md` untuk progres per tahap.

## Fitur yang direncanakan

- Pelacakan waktu coding aktif dengan idle detection (jeda otomatis setelah 5 menit tanpa aktivitas, bisa diubah).
- Pencatatan commit dari semua sumber, termasuk commit yang dibuat lewat terminal.
- Skor kontribusi gabungan per hari: commit, menit aktif, dan file yang diedit.
- Heatmap 365 hari di sidebar, klik satu hari untuk detailnya.
- Mode lokal secara default. Sinkronisasi GitHub opsional ke private Gist untuk backup dan multi-device.

## Privasi

- Semua data disimpan di mesin kamu secara default.
- Tidak ada isi file atau diff yang dikirim ke mana pun.
- Sync GitHub hanya mengirim agregat harian. Pesan commit tidak ikut kecuali opsi `devpulse.sync.includeCommitMessages` diaktifkan.

## Pengembangan

```bash
npm install
npm run compile
npm test
```

Tekan `F5` di VS Code untuk membuka Extension Development Host.

## Lisensi

MIT
