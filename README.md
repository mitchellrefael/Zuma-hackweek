# Zuma-hackweek

Prototipe game bergaya Zuma berbasis HTML5 Canvas & JavaScript untuk **openSUSE Hack Week**, diuji secara lokal di atas lingkungan Virtual Machine openSUSE.

## Fitur Utama
- **Arena & Lintasan Spiral:** Arena bergaya kuil dengan lintasan spiral 3 putaran yang mengarah ke *skull pit*.
- **Mekanik Match-3+ & Kombo:** Pencocokan 3 atau lebih bola berwarna sama, *chain reaction*, efek partikel, dan *popup* kombo beruntun.
- **Kontrol Cannon & Swap:** Menembakkan bola serta menukar warna bola aktif/berikutnya (`Klik Kanan` atau `Spasi`).
- **Sistem Nyawa & Progresi:** Sistem 3 nyawa, peningkatan *wave*, serta alur *Game Over* dan *Main Lagi*.

## Cara Menjalankan Secara Lokal
1. Masuk ke direktori proyek:cd ~/hackweek-zuma/Zuma
2. Jalankan server HTTP lokal: python3 -u -m http.server 8080 --bind 127.0.0.13. Buka `http://127.0.0.1:8080` di browser.

## Catatan Lingkungan openSUSE
Dikembangkan dan diuji pada VM openSUSE sebagai eksplorasi prototipe game ringan berbasis web di ekosistem Linux / openSUSE Hack Week.
