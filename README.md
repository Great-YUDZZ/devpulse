# DevPulse

Catat berapa lama kamu coding di VS Code, commit apa saja yang dibuat, dan perubahan apa yang terjadi, lalu tampilkan semuanya sebagai heatmap kontribusi ala GitHub di sidebar.

## Fitur

- Pelacakan waktu coding aktif dengan idle detection. Aktivitas dihitung dari event editor, dan jeda otomatis setelah 5 menit tanpa aktivitas (bisa diubah di pengaturan).
- Pencatatan edit dan file yang diubah per project dan per bahasa.
- Pembacaan commit langsung dari git log, termasuk commit yang dibuat lewat terminal, dengan deduplikasi berdasarkan SHA.
- Skor kontribusi gabungan per hari: commit dikali 10, ditambah menit aktif dibagi 10, ditambah file unik dikali 2.
- Heatmap 365 hari di sidebar dengan warna Pulse Emerald mengikuti tema gelap atau terang VS Code. Klik satu hari untuk melihat detailnya: skor, menit, edit, commit, project, bahasa, dan jam aktif.
- Streak harian, total tahunan, project teraktif minggu ini, dan daftar commit terbaru.
- Status bar yang menampilkan waktu coding hari ini. Klik status bar atau jalankan command pause untuk menghentikan pelacakan sementara.
- Mode lokal sebagai default. Sinkronisasi GitHub bersifat opsional.

## Sinkronisasi GitHub (opsional)

Atur `devpulse.sync.mode` ke `github`, lalu jalankan command **DevPulse: Sync to GitHub** atau tombol Sync di sidebar. Login memakai akun GitHub bawaan VS Code dengan scope `gist`. Data yang disinkronkan adalah agregat harian ke satu private Gist bernama `DevPulse sync data`, yang bisa dipakai untuk backup dan multi-device. Push dilakukan tertunda 2 menit setelah perubahan lokal.

Catatan: sync ini tidak bisa membuat heatmap waktu atau edit muncul di grafik profil github.com, karena GitHub hanya menerima commit asli yang di-push. Fungsinya adalah backup dan sinkron antar VS Code kamu sendiri.

## Pengaturan

| Pengaturan | Default | Keterangan |
| --- | --- | --- |
| `devpulse.idleTimeoutMinutes` | `5` | Menit tanpa aktivitas sebelum waktu berhenti dihitung |
| `devpulse.goalMinutesPerDay` | `120` | Target menit coding per hari untuk status bar dan sidebar |
| `devpulse.excludePatterns` | `[]` | Pola glob file yang tidak dilacak, contoh `**/*.lock` atau `secrets/**` |
| `devpulse.sync.mode` | `local` | `local` atau `github` |
| `devpulse.sync.includeCommitMessages` | `false` | Ikutkan pesan commit saat sync ke GitHub |

## Perintah

- **DevPulse: Pause or Resume Tracking**: jeda atau lanjutkan pelacakan.
- **DevPulse: Refresh Dashboard**: panen ulang commit lalu muat ulang sidebar.
- **DevPulse: Sync to GitHub**: tarik, gabungkan, lalu kirim data ke private Gist.
- **DevPulse: Show Info**: ringkasan status singkat.

## Privasi

- Semua data disimpan di mesin kamu secara default, di folder data extension VS Code.
- Tidak ada isi file atau diff yang dikirim ke mana pun. Hanya path relatif dan nama folder project yang disimpan.
- Sync GitHub hanya mengirim agregat harian. Pesan commit tidak ikut kecuali `devpulse.sync.includeCommitMessages` diaktifkan.
- Mode pause menghentikan semua pencatatan waktu dan edit.

## Pengembangan

```bash
npm install --no-bin-links
npm run compile
npm run lint
npm test
npm run vsix
```

Flag `--no-bin-links` diperlukan hanya jika folder project berada di filesystem yang tidak mendukung symlink, seperti flashdisk exFAT. Di filesystem biasa, `npm install` biasa juga berfungsi.

Tekan `F5` di VS Code untuk membuka Extension Development Host.

## Lisensi

MIT
