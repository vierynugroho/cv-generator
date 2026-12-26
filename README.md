# CV Generator

Aplikasi web statis untuk membuat dan memperbarui CV, lalu menyimpannya sebagai PDF A4. Tanpa build dan tanpa server.

- Dua template: dengan foto, dan ATS (polos, tanpa foto).
- Unggah CV lama (PDF, DOCX, TXT, atau gambar/scan) untuk mengisi form secara otomatis.
- Buat versi Inggris atau Indonesia dengan penerjemah bawaan Chrome.
- Beberapa CV sekaligus; bagian dan item bisa diurutkan atau disembunyikan.

## Menjalankan

Buka `index.html` di Chrome. Untuk Vercel: impor repo, pilih preset **Other**, tanpa build command.

## Data

CV dan foto disimpan di `localStorage` browser dan tidak dikirim ke server. Data tidak berpindah antar browser atau alamat situs; pakai **Cadangkan** dan **Pulihkan**. OCR mengunduh mesin dan data bahasa dari jsDelivr, tetapi file tetap diproses di browser.

Jangan commit data pribadi ke repo ini. `data.js` hanya berisi contoh.

## Pustaka

`vendor/` berisi pdf.js, Tesseract.js, node-qrcode, dan font Figtree. Lisensinya ada di `vendor/licenses/`.
