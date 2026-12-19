# Laporan Dokumentasi Pengujian Perangkat Lunak (UAS)

---

## Identitas Mahasiswa

| Keterangan | Data |
| :--- | :--- |
| **Nama** | Suniaramana Mardana Putra |
| **NIM** | 2455011006 |
| **Program Studi** | D-4 Teknologi Rekayasa Perangkat Lunak (TRPL) |
| **Jurusan** | Teknik Informatik (TI) |
| **Fakultas** | Fakultas Teknik dan Kejuruan (FTK) |
| **Universitas** | Universitas Pendidikan Ganesha (Undiksha) |
| **Mata Kuliah** | Pengujian Perangkat Lunak (System Testing) |
| **Tanggal** | 20 Desember 2026 |
| **Proyek Uji** | NODE-MART Kiosk (`systemtestingproject`) |
| **Framework Pengujian** | Vitest v4.1.12 |

---

## 1. Ringkasan Eksekusi Test

Pengujian dijalankan terhadap seluruh *test suite* menggunakan Vitest dengan reporter *verbose* (`--reporter=verbose`). Hasil eksekusi terakhir adalah sebagai berikut:

| Metrik Eksekusi | Hasil |
| :--- | :--- |
| **Total File Test** | 11 file (`10 passed`, `1 failed`) |
| **Total Test Case** | 292 test case |
| **Jumlah Pass** | **253** (termasuk **59/59** test case baru pada `test/uas.custom.test.js`) |
| **Jumlah Fail** | **2** (pada `test/inventory.bughunt.test.js` akibat *planted bug* di `src/inventory.js`) |
| **Jumlah Todo (Stub Latihan)** | 37 (`test/practice/*.practice.test.js`) |
| **Durasi Eksekusi Total** | **1.90s** (`transform 2.05s`, `setup 0ms`, `import 4.05s`, `tests 653ms`, `environment 5ms`) |

> **Catatan:** Seluruh file kode sumber pada direktori `src/` maupun file pengujian lama pada direktori `test/` tidak diubah atau dihapus selama proses pengujian ini.

---

## 2. Daftar Test Case Baru yang Dibuat

Seluruh *test case* baru ditempatkan pada file [test/uas.custom.test.js](file:///d:/TRPL/MATKUL/Semester%205/Pengujian%20Perangkat%20Lunak/systemtestingproject/test/uas.custom.test.js) yang mencakup 8 modul di `src/` dengan total **59 eksekusi test** (termasuk skenario terparameterisasi `it.each`).

| ID Test | File/Modul | Skenario Pengujian | Jenis Pengujian | Input | Expected Result | Actual Result | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **TC-01** | `src/errors.js` | Verifikasi hierarki pewarisan 8 *custom error* | Positive | `new <ErrClass>("pesan uji")` untuk `UnknownProductError`, `InvalidBarcodeError`, `InvalidQuantityError`, `AgeRestrictedError`, `CouponError`, `PaymentError`, `InsufficientStockError`, `InventoryError` | Setiap instance merupakan turunan dari kelasnya, `KioskError`, dan `Error` dengan `message` yang sesuai | Sesuai harapan (8/8 lulus) | **Pass** |
| **TC-02** | `src/products.js` | Pengambilan data produk & nilai *default* via `getProduct` | Positive | `COFFEE`, `MILK`, `CIDER`, `SHOT` | Mengembalikan objek `Product` dengan properti lengkap (`taxExempt`, `ageRestricted`, `maxPerTxn`, `category: "general"`) | Sesuai harapan | **Pass** |
| **TC-03** | `src/products.js` | Immutability objek `Product` (`Object.freeze`) | Edge Case | `coffee.priceCents = 1` pada objek dari `getProduct(COFFEE)` | `Object.isFrozen(coffee) === true` dan melempar `TypeError` | Sesuai harapan | **Pass** |
| **TC-04** | `src/products.js` | Penolakan SKU tidak terdaftar pada `getProduct` | Negative | `"9999999999999"`, `""`, `null` | Melempar `UnknownProductError` | Sesuai harapan | **Pass** |
| **TC-05** | `src/products.js` | Validasi `parseBarcode` untuk input valid dan tidak valid | Positive & Negative | `COFFEE`, `"5901234123450"`, `"123"`, `5901234123457` | `COFFEE` dikembalikan; sisanya melempar `InvalidBarcodeError` | Sesuai harapan | **Pass** |
| **TC-06** | `src/products.js` | Korupsi 1 digit pada setiap barcode di `CATALOG` | Boundary | Setiap SKU di `CATALOG` diubah 1 digit di tiap posisi | `isValidBarcode(corrupted)` mengembalikan `false` | Sesuai harapan | **Pass** |
| **TC-07** | `src/products.js` | Penolakan *prefix* tidak valid pada `ean13CheckDigit` | Negative | `"59012341234"`, `"5901234123456"`, `"59012341234a"`, `590123412345`, `null` | Melempar `InvalidBarcodeError` | Sesuai harapan (5/5 lulus) | **Pass** |
| **TC-08** | `src/inventory.js` | Inisialisasi `StockLedger` tanpa argumen | Positive | `new StockLedger()`, lalu `stockOf(COFFEE)` dan `stockOf("SKU-TIDAK-ADA")` | Mengembalikan `0` | Sesuai harapan | **Pass** |
| **TC-09** | `src/inventory.js` | Constructor menolak *initial stock* `0`, negatif, atau float | Negative | `{ [COFFEE]: 0 }`, `{ [COFFEE]: -5 }`, `{ [COFFEE]: 1.5 }` | Melempar `InventoryError` | Sesuai harapan | **Pass** |
| **TC-10** | `src/inventory.js` | `setStock` menerima `0` dan menolak input non-integer/negatif | Boundary & Negative | `0`; lalu `-1`, `1.5`, `"10"`, `NaN`, `Infinity`, `null`, `true` | `setStock(COFFEE, 0)` berhasil; input invalid melempar `InventoryError` | Sesuai harapan | **Pass** |
| **TC-11** | `src/inventory.js` | `release` pada SKU baru & validasi qty pada `release`/`restock` | Edge Case & Negative | `release(NOTEBOOK, 3)`; invalid: `0`, `-2`, `1.5`, `"2"`, `NaN`, `true` | Stok `NOTEBOOK` menjadi `3`; input invalid melempar `InventoryError` | Sesuai harapan | **Pass** |
| **TC-12** | `src/inventory.js` | `reserve` melebihi stok yang tersedia | Negative | `reserve(SANDWICH, 11)` saat stok `10` | Melempar `InsufficientStockError` dan stok tetap `10` | Sesuai harapan | **Pass** |
| **TC-13** | `src/inventory.js` | Batas `isLow` di sekitar nilai `threshold` | Boundary | `(4, 5)`, `(5, 5)`, `(6, 5)` | Mengembalikan `true`, `false`, `false` | Sesuai harapan (3/3 lulus) | **Pass** |
| **TC-14** | `src/cart.js` | `cart.add()` mengembalikan `CartLine` yang *frozen* | Positive | `cart.add(COFFEE, 3)` | Instance `CartLine`, `Object.isFrozen === true`, `qty: 3`, `lineTotalCents: 1050` | Sesuai harapan | **Pass** |
| **TC-15** | `src/cart.js` | `remove` SKU tidak ada & penghapusan item terakhir | Edge Case | `cart.remove(NOTEBOOK)` (tidak ada di cart), lalu hapus semua item | No-op untuk SKU tidak ada; `isEmpty === true` dan `subtotalCents === 0` | Sesuai harapan | **Pass** |
| **TC-16** | `src/cart.js` | Batas `maxPerTxn` secara bertahap dan sekaligus | Boundary & Negative | `add(SHOT, 2)` x2 + `add(SHOT, 1)`; `add(SHOT, 5)` | Penambahan ke-5 melempar `InvalidQuantityError` | Sesuai harapan | **Pass** |
| **TC-17** | `src/cart.js` | `verifyAge` dengan SKU tidak dikenal | Negative | `cart.verifyAge("0000000000000")` | Melempar `UnknownProductError` | Sesuai harapan | **Pass** |
| **TC-18** | `src/cart.js` | Perilaku `clear()` terhadap status `_ageVerified` | Edge Case | `verifyAge(CIDER)` -> `add(CIDER)` -> `clear()` -> `add(CIDER)` | `clear()` mengosongkan item, namun status `_ageVerified` tetap aktif | Sesuai harapan | **Pass** |
| **TC-19** | `src/pricing.js` | `computeTax` pada keranjang campuran `taxExempt` | Positive | `COFFEE` x2 (`700`) + `MILK` x2 (`850`), `rateBps`: default, `0`, `1000` | Pajak hanya dihitung dari `COFFEE`: `58`, `0`, `70` | Sesuai harapan | **Pass** |
| **TC-20** | `src/pricing.js` | `calculateTotals` dengan *stacked coupons* dan batas subtotal | Positive & Boundary | `["WELCOME10", "HALFOFF"]`; `["HALFOFF", "HALFOFF", "HALFOFF"]` pada `700` | Diskon `420` (`total: 303`); diskon dibatasi maksimal `700` (`total: 0`) | Sesuai harapan | **Pass** |
| **TC-21** | `src/pricing.js` | `calculateTotals` dengan penukaran `loyaltyPoints` | Positive & Boundary | `loyaltyPoints: 250` dan `5000` pada subtotal `1000` | Diskon `250` (`total: 812`); diskon dibatasi `1000` (`total: 0`) | Sesuai harapan | **Pass** |
| **TC-22** | `src/pricing.js` | `applyCoupon` kupon kadaluarsa, batas *min-spend*, & *cap* `fixed` | Negative & Boundary | `EXPIRED1`, `SAVE5` (`2398`), `SUMMER` (`199`) | `CouponError` untuk `EXPIRED1` & `SAVE5`; `SUMMER` menjadi `199` | Sesuai harapan | **Pass** |
| **TC-23** | `src/pricing.js` | `bogoDiscount` dengan rasio *custom* dan `get=0` | Positive & Edge Case | `(500, 4, 1, 1)` dan `(500, 5, 2, 0)` | Mengembalikan `1000` dan `0` | Sesuai harapan | **Pass** |
| **TC-24** | `src/pricing.js` | `roundDiv` pembagi `0`, non-integer, dan pembagi negatif | Negative & Edge Case | `(10, 0)`, `(1.5, 2)`, `(10, "2")`, `(0, 7)`, `(5, -2)` | `TypeError` untuk 3 input pertama; `0` dan `-3` untuk sisanya | Sesuai harapan | **Pass** |
| **TC-25** | `src/pricing.js` | Validasi input invalid pada `pointsEarned` dan `redeem` | Negative | `-1`, `1.5`, `"10"`, `NaN` | Melempar `RangeError` | Sesuai harapan | **Pass** |
| **TC-26** | `src/payment.js` | Fungsi `payment()` menghasilkan objek *frozen* & menolak non-int | Positive & Negative | `payment("card", 1500)`; invalid: `10.5`, `NaN`, `"100"`, `null` | Frozen `{ kind: "card", amountCents: 1500 }`; invalid `PaymentError` | **Pass** | **Pass** |
| **TC-27** | `src/payment.js` | Batas minimum dan maksimum `payCard` serta input non-integer | Boundary & Negative | `1`, `1_000_000`, `1_000_001`, `10.5`, `NaN` | `1` & `1_000_000` sukses; sisanya melempar `PaymentError` | **Pass** | **Pass** |
| **TC-28** | `src/payment.js` | Penolakan nilai tidak valid pada `payCash`, `changeBreakdown`, `splitPay` | Negative | `payCash(-1, 100)`, `payCash(500, 499)`, `changeBreakdown(-1/0.5/NaN/"100")`, `splitPay` dengan `-100`/`0` | Melempar `PaymentError` | Sesuai harapan | **Pass** |
| **TC-29** | `src/payment.js` | `toCents` dengan spasi tepi, *sub-cent*, `NaN`, dan `undefined` | Edge Case & Negative | `" 12.34 "`, `"0.00"`, `"1.005"`, `NaN`, `undefined` | `1234`, `0`; sisanya melempar `PaymentError` | Sesuai harapan | **Pass** |
| **TC-30** | `src/receipt.js` | `renderReceipt` untuk order `taxExempt` & daftar `items` kosong | Positive & Edge Case | `MILK` x2 (`discountCents: 0`, `earnedPoints: 85`); `items: []` | Baris `DISCOUNT` tidak tampil, `+85 loyalty points` tampil; `items: []` tidak error | Sesuai harapan | **Pass** |
| **TC-31** | `src/receipt.js` | `formatMoney`, `paginate`, dan `transactionId` pada kondisi batas | Negative & Boundary | `Infinity`, `-Infinity`; `paginate(["baris-1"], 1)` & invalid `perPage`; `2026-12-31 23:59:59` | `TypeError` (`formatMoney`), `RangeError` (`paginate`), `"TXN-20261231-235959"` | Sesuai harapan | **Pass** |
| **TC-32** | `src/terminal.js` | `runCardCheckout` dengan *custom* `idempotencyKey` & nominal > limit | Positive & Negative | `idempotencyKey: "CUSTOM-KEY-01"`; `totalCents: 1_000_001` | Key diteruskan ke `charge`; nominal > limit melempar `PaymentError` | Sesuai harapan | **Pass** |
| **TC-33** | `src/terminal.js` | Validasi `authCode` dan `amountCents` pada `runCardRefund` | Negative | `authCode`: `""`, `null`, `123`, `undefined`; `amountCents`: `0`, `-50`, `1.5`, `NaN`, `"500"` | Melempar `PaymentError` tanpa memanggil `terminal.refund` | Sesuai harapan | **Pass** |
| **TC-34** | `src/terminal.js` | `runCardRefund` saat *declined* dan saat *retries* habis | Negative | Mock `declined`; mock 3x *reject* (`ERR_1`, `ERR_2`, `ERR_FINAL`) | *Declined* `attempts: 1`; *exhausted* `reason: "unreachable"`, `error: "ERR_FINAL"` | Sesuai harapan | **Pass** |
| **TC-35** | `src/terminal.js` | Jadwal *exponential backoff* (`retries` 1–4) | Boundary | `(1, 100)`, `(2, 100)`, `(3, 100)`, `(4, 50)` | Durasi *sleep*: `[]`, `[100]`, `[100, 200]`, `[50, 100, 200]` | Sesuai harapan (4/4 lulus) | **Pass** |
| **TC-36** | `src/terminal.js` | *Contract violation*, `FlakyCardTerminal` via `Math.random`, & `vi.useFakeTimers()` | Edge Case | Respons `undefined`, `{}`, throw `"RAW_STRING_ERROR"`; `Math.random` (`0.01`, `0.07`, `0.15`, `0.5`); `advanceTimersByTimeAsync(200)` | `malformed` / `unreachable`, seluruh cabang `FlakyCardTerminal` teruji, *fake timer* deterministik | Sesuai harapan | **Pass** |

---

## 3. Temuan Bug

### A. Bug yang Menyebabkan Test Suite Fail

Pada eksekusi *test suite* keseluruhan, terdapat **2 test case yang Fail** pada [test/inventory.bughunt.test.js](file:///d:/TRPL/MATKUL/Semester%205/Pengujian%20Perangkat%20Lunak/systemtestingproject/test/inventory.bughunt.test.js) karena adanya *bug* pada kode sumber:

- **Nama File:** [src/inventory.js](file:///d:/TRPL/MATKUL/Semester%205/Pengujian%20Perangkat%20Lunak/systemtestingproject/src/inventory.js#L24-L25)
- **Nomor Baris Kode:** Baris **24** (di dalam method `StockLedger.reserve(sku, qty)`).
- **Cuplikan Kode Bermasalah:**
  ```js
  23|     const available = this._stock.get(sku) ?? 0;
  24|     if (qty >= available) {
  25|       throw new InsufficientStockError(`want ${qty} of ${sku}, only ${available} on shelf`);
  26|     }
  ```
- **Akar Masalah:** Penggunaan operator perbandingan `>=` (*greater than or equal*) menyebabkan kondisi dianggap kekurangan stok meskipun jumlah yang diminta (`qty`) **sama persis** dengan jumlah stok yang tersedia (`available`). Akibatnya, unit terakhir pada rak tidak pernah bisa dibeli atau direservasi.
- **Detail Kegagalan:**
  - `stock 5, reserve 5, succeeds=true` → *Expected:* sisa stok `0`; *Actual:* melempar `InsufficientStockError: want 5 of 5901234123457, only 5 on shelf`.
  - `stock 1, reserve 1, succeeds=true` → *Expected:* sisa stok `0`; *Actual:* melempar `InsufficientStockError: want 1 of 5901234123457, only 1 on shelf`.
- **Rekomendasi Perbaikan:** Ubah operator pada baris 24 dari `>=` menjadi `>`:
  ```js
  if (qty > available) {
    throw new InsufficientStockError(`want ${qty} of ${sku}, only ${available} on shelf`);
  }
  ```

### B. Catatan Potensi Bug / Edge Case Tambahan (Analisis Statis)

Selain *bug* di atas, ditemukan beberapa potensi kelemahan pada kode sumber yang perlu diperhatikan pada pengembangan selanjutnya:
1. **[src/cart.js](file:///d:/TRPL/MATKUL/Semester%205/Pengujian%20Perangkat%20Lunak/systemtestingproject/src/cart.js):** Method `clear()` hanya menghapus `_lines`, tetapi tidak mengosongkan `_ageVerified`. Jika objek `Cart` dipakai ulang untuk pelanggan berikutnya setelah `clear()`, status verifikasi usia sebelumnya masih terbawa.
2. **[src/pricing.js](file:///d:/TRPL/MATKUL/Semester%205/Pengujian%20Perangkat%20Lunak/systemtestingproject/src/pricing.js):** `applyCoupon(cart, code, today)` tidak memiliki nilai *default* untuk `today`. Jika dipanggil tanpa `today` (`undefined`), perbandingan `undefined > coupon.validUntil` bernilai `false`, sehingga kupon kadaluarsa tetap lolos.
3. **[src/payment.js](file:///d:/TRPL/MATKUL/Semester%205/Pengujian%20Perangkat%20Lunak/systemtestingproject/src/payment.js):** `payCash` dan `splitPay` tidak memvalidasi `Number.isInteger` maupun `NaN` secara eksplisit (misalnya `payCash(100, NaN)` menghasilkan `NaN` tanpa melempar `PaymentError`).
4. **[src/terminal.js](file:///d:/TRPL/MATKUL/Semester%205/Pengujian%20Perangkat%20Lunak/systemtestingproject/src/terminal.js):** Pada fungsi `classify`, ekspresi `lastError ? lastError.message : "unknown"` menghasilkan `error: undefined` jika terminal melempar nilai non-`Error` (seperti *string*).

---

## 4. Cara Menjalankan Test

Dosen atau penguji dapat mereproduksi seluruh hasil pengujian di atas melalui terminal dari direktori *root* proyek dengan perintah berikut:

1. **Menjalankan seluruh test suite:**
   ```bash
   npm test
   ```
   *(Atau dengan output rinci per test case:)*
   ```bash
   npm run test:verbose
   ```

2. **Menjalankan hanya file test baru (`test/uas.custom.test.js`):**
   ```bash
   npx vitest run test/uas.custom.test.js
   ```

3. **Alternatif pada Windows PowerShell (jika `ExecutionPolicy` memblokir `npm.ps1` / `npx.ps1`):**
   ```powershell
   node .\node_modules\vitest\vitest.mjs run --reporter=verbose
   ```
   atau khusus file test baru:
   ```powershell
   node .\node_modules\vitest\vitest.mjs run test/uas.custom.test.js
   ```
