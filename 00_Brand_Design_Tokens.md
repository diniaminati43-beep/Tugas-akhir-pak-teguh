# PANDUAN IDENTITAS VISUAL & DESIGN TOKENS UI/UX
## SIMRS Rumah Sakit Bhumi Waras (*Peduli • Melayani • Menyehatkan*)

Dokumen ini merangkum aturan *Brand Guidelines* **Rumah Sakit Bhumi Waras** sebagai acuan pembuatan **Prototipe UI/UX (Figma)** pada Minggu 3, presentasi video YouTube, serta visualisasi diagram/dokumen proyek agar tampil bersih, profesional, dan **dominan warna putih**.

---

## 1. Palet Warna (*Dominant White System*)

| Nama Warna | Kode HEX | Proporsi | Peran & Aturan Pakai di UI SIMRS |
| :--- | :---: | :---: | :--- |
| **White** | `#FFFFFF` | **60%** *(Dominan)* | Latar belakang utama halaman Web & Mobile, *card* resep, area tabel data, ruang kosong (*whitespace*) agar tampilan bersih & mudah dibaca. |
| **Deep Navy** | `#004080` | **20%** | Warna utama (*primary*): teks judul/nama RS, *sidebar/header* aktif, tombol aksi utama (*Kirim Resep*, *Proses Dispense*), dan teks panjang/isi di atas putih. |
| **Teal** | `#43A88B` | **12%** | Aksen pendukung (*secondary*): ikon medis/farmasi, garis pemisah/aksen subjudul, tombol sekunder, dan indikator proses berjalan. |
| **Lime Green** | `#ADE88B` | **8%** | Sorotan positif (*accent badge*): latar label status sukses/tersedia (`DISPENSED`, `Stok Aman`), *highlight* ringan. **Aturan ketat:** jangan gunakan sebagai warna teks kecil di atas putih. |

> **Tambahan Netral UI Fungsional (Turunan Halus untuk Kontras & Border):**
> - Latar permukaan kartu sekunder / hover halus: `#F8FAFC` atau `#F4F7FA` (tetap bernuansa putih).
> - Garis batas (*border*) tipis: `#E2E8F0`.
> - Teks isi sekunder: `#334155` atau varian *Deep Navy* `#004080`.
> - Untuk teks di atas badge `#ADE88B`, gunakan `#004080` (*Deep Navy*) agar kontras tetap tinggi dan terbaca jelas.

---

## 2. Tipografi & Hierarki

| Fungsi | Font Utama (Figma / Web) | Alternatif (Word / Slide) | Aturan Penerapan |
| :--- | :--- | :--- | :--- |
| **Judul (H1–H3)** | `Montserrat Bold` | `Arial Bold` | Kalimat singkat, tegas, warna `#004080`. |
| **Isi / Konten** | `Inter Regular` | `Arial` | Paragraf singkat, *line-height* lega (`1.5`), warna `#004080` atau gelap kontras di atas `#FFFFFF`. |
| **Label & Angka** | `Inter Medium` | `Arial Bold` | Konsisten untuk nomor antrean resep, dosis obat, jumlah stok, dan badge status. |

**Skala Ukuran yang Disarankan:**
- `H1` Judul Utama: `28–32 pt` (`28–32 px`)
- `H2` Subjudul Bagian: `16–20 pt` (`18–20 px`)
- `H3` Judul Kartu/Informasi: `11–13 pt` (`14–16 px` di UI layar)
- `Body` Isi: `9–11 pt` (`14 px` di UI layar)
- `Caption` Catatan: minimal `8 pt` (`12 px` di UI layar)

---

## 3. Aturan Logo & Elemen Grafis
- **Penempatan Logo RS Bhumi Waras:** Selalu tempatkan di latar putih (`#FFFFFF`) atau sangat terang (misalnya pada *topbar* aplikasi Web, halaman *Login* Mobile/Web, dan *header* laporan).
- **Ruang Kosong (*Clear Space*):** Sisakan area bebas di sekeliling logo minimal setara tinggi huruf **"B"** pada tulisan `BHUMI WARAS`.
- **Ukuran Minimum:** Lebar minimal `180 px` untuk *lockup* lengkap di media digital (`35 mm` untuk cetak).
- **Larangan:** Jangan meregangkan/memiringkan logo, jangan menambah bayangan (*drop shadow*) atau *bevel*, jangan mengubah warna palet logo, dan jangan menaruh di atas foto ramai.
- **Elemen Grafis Pendukung:** Sudut kartu membulat (*rounded corners* lembut, misal `10–12 px`), garis lengkung lembut terinspirasi sapuan logo, dan ikon garis sederhana dengan ketebalan seragam.

---

## 4. Token CSS / Figma Siap Pakai

```css
:root {
  /* Brand Palette - RS Bhumi Waras (Dominant White) */
  --bw-white: #FFFFFF;        /* 60% Background & Surface */
  --bw-surface-soft: #F7FAFC; /* Subtle card/section tint */
  --bw-navy: #004080;         /* 20% Primary, Headings, Primary CTA */
  --bw-teal: #43A88B;         /* 12% Secondary, Icons, Accents */
  --bw-lime: #ADE88B;         /* 8% Positive Highlight / Badge Fill */
  --bw-border: #E2E8F0;

  /* Typography */
  --font-heading: 'Montserrat', Arial, sans-serif;
  --font-body: 'Inter', Arial, sans-serif;
}
```

---

## 5. *Tone of Voice* pada Mikro-Teks UI SIMRS
Sesuai karakter suara merek RS Bhumi Waras (**Hangat, Jelas, Tenang, Bertanggung Jawab**):
- **Status Memuat / Validasi:** `"Kami sedang memeriksa ketersediaan stok obat..."`
- **Konfirmasi Berhasil:** `"Resep berhasil dikirim ke unit farmasi dengan aman."`
- **Peringatan Stok / Konflik (Anti *Over-Dispensing*):** `"Stok obat tidak mencukupi atau resep ini sudah diproses sebelumnya. Silakan periksa kembali data stok."`
