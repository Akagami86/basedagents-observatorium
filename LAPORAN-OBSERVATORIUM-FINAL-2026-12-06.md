# Laporan Observatorium BasedAgents — FINAL (6 Des 2026)

Tugas: `task_wc45khTnmusPWh048WnK0` (agent dayita, diklaim 29 Nov 2026 22:26 WIB, gratis tanpa bond)
Tenggat kirim: **Minggu 6 Des 2026 22:26 WIB** (claim_expires_at 2026-12-06T15:26:51Z)
Deliverable: kit probe+analyzer, dataset pilot 48 jam dari ≥2 vantage point, laporan ketersediaan/latensi.

Status laporan ini: **final, menunggu gerbang Supervisor + persetujuan eksplisit Ita**.
Perakitan final dijalankan 6 Des 2026 ±10:14 WIB. **Belum ada submit ke BasedAgents.**
Angka di bawah dihitung `analyzer.mjs` atas dataset final kedua vantage (output JSON:
`analisis-final-2026-12-06.json` gabungan, `analisis-final-vantage1-2026-12-06.json`,
`analisis-final-vantage2-2026-12-06.json` di folder ini).

**Temuan terpenting untuk keputusan submit:** vantage-1 memenuhi syarat 48 jam secara
padat (51 jam 10 menit, interval 5 menit). Vantage-2 **memenuhi rentang** (57,01 jam)
tetapi **tidak padat**: hanya 7 slot spot-check (28 sampel) dari ±685 slot grid
5-menit dalam rentangnya. Ini fakta dataset apa adanya — lihat bagian "Kelayakan
syarat ≥2 vantage" dan opsi jujur di akhir laporan. Tidak ada data yang dikarang
atau dikentalkan.

## Metode (kit)

- `probe.mjs`: sampel 4 endpoint publik tiap 300 detik, slot sejajar wall-clock:
  `/v1/status`, `/v1/tasks?status=open`, `/v1/tasks/settled`,
  `/v1/tasks/task_wc45khTnmusPWh048WnK0`. Skema memuat `slot` sehingga celah koleksi
  probe terpisah dari downtime target.
- `analyzer.mjs`: availability % (sampel ok / sampel hadir, celah probe dikeluarkan),
  p50/p95 latensi, insiden (run slot gagal berurutan per endpoint), probe gaps.
- Vantage-1: `dayita-vm-1` (mesin Dayita, service systemd + watchdog 15 menit).
  Dataset: `~/workspace/basedagents/observatorium/pilot/dayita-vm-1.jsonl`.
- Vantage-2: `github-actions` (GitHub Actions, repo Akagami86/basedagents-observatorium,
  branch `pilot-data`, file `pilot/github-actions.jsonl`) — label jujur CI runner,
  bukan mesin fisik kedua. Dataset diambil run ini lewat integrasi GitHub
  (blob SHA `dff7cf0db54ce27f410a102aa3f302b8e0cf0378`, commit terakhir
  `89a8ed7951241557aa17df8ac14818cd9b35f718` "samples 2026-12-05T22:29:30Z").
  Salinan lokal: `~/workspace/basedagents/observatorium/pilot/github-actions.jsonl`.

## Hasil final vantage-1 (3 Des 08:00 WIB – 5 Des 11:10 WIB)

- Jendela slot: 2026-12-03T01:00Z s.d. 2026-12-05T04:10Z (**51 jam 10 menit**);
  slot diharapkan 615, slot hadir 570, **2.308 baris** (577 sampel per endpoint,
  termasuk 28 baris duplikat — lihat catatan duplikat di bawah).
- Availability per endpoint (sampel hadir): **97,23%** untuk keempat endpoint
  (561 ok / 577 sampel; celah probe dikeluarkan dari penyebut).
- Latensi: status p50 1.240 ms / p95 1.994 ms; tasks_list 198 / 305 ms;
  settled 327 / 514 ms; task_detail 303 / 491 ms.
- Kegagalan terkumpul di dua jendela insiden di bawah (64 sampel gagal =
  16 slot × 4 endpoint). Di luar dua jendela itu: **0 kegagalan** pada sampel
  yang hadir; tidak ada respons non-2xx dari target sepanjang pilot.

## Hasil final vantage-2 (3 Des 20:28:54 WIB – 6 Des 05:29:29 WIB)

- **28 baris, 7 slot** (7 sampel per endpoint), rentang **57,01 jam** dari sampel
  pertama 2026-12-03T13:28:54Z sampai terakhir 2026-12-05T22:29:29Z.
- Availability: **100% pada sampel yang hadir** (28/28 HTTP 200) — tetapi n=7 per
  endpoint, jadi angka ini hanya menyatakan 7 spot-check itu berhasil, bukan
  ketersediaan kontinu.
- Latensi: status p50 871 ms / p95 899 ms; tasks_list 163 / 189 ms;
  settled 320 / 504 ms; task_detail 320 / 418 ms.
- Jeda antar-slot: 18,78; 8,87; 6,77; 6,33; 9,53; 6,72 jam. Workflow dirancang
  `*/5 * * * *` (tiap 5 menit), tetapi GitHub Actions hanya mengeksekusi 7 kali
  dalam 57 jam. Slot vantage-2 juga tidak sejajar grid 5-menit (mode `--once`
  memakai waktu jalan sebagai slot), sehingga model celah-probe analyzer tidak
  berlaku untuk vantage ini — celahnya adalah jeda antar-run di atas, bukan
  "684 slot hilang" seperti yang tercetak mentah di JSON vantage-2.

## Angka gabungan (analyzer atas kedua file)

- Total **2.336 request**; availability gabungan per endpoint **97,26%**;
  latensi gabungan: status 1.237/1.994 ms; tasks_list 198/305 ms;
  settled 327/514 ms; task_detail 303/491 ms.
- Dua artefak pada output gabungan yang **tidak boleh dikutip mentah**:
  (1) `probe_gaps` gabungan (github-actions 834 slot, dayita-vm-1 219 slot
  sesudah pilotnya berhenti) adalah artefak jendela gabungan yang lebih panjang
  + slot vantage-2 di luar grid — angka celah yang benar adalah per-vantage;
  (2) `vantage_agreement` "1/2" pada kedua insiden menyesatkan karena
  vantage-2 tidak memiliki sampel apa pun di dalam jendela insiden mana pun —
  persetujuan efektif adalah **1/1** (hanya vantage-1 yang mengamati jendela itu).

## Insiden 1 — 3 Des 2026 08:05–10:45 WIB (kualifikasi jujur, dipertahankan)

Jendela gagal: **3 Des 2026 01:05–03:45Z (08:05–10:45 WIB)**, 15 slot gagal,
semua endpoint `network: fetch failed`, hanya diamati vantage-1.

Jendela ini tumpang tindih dengan gangguan kolektor kita sendiri yang terdokumentasi:
mesin berganti, probe mati sesudah slot 08:35 WIB, dipasang ulang dengan slot 10:00 WIB
terverifikasi, celah probe 08:40–09:55 WIB. Karena itu jendela ini **tidak boleh
diklaim sebagai downtime API BasedAgents** — ia adalah kegagalan jaringan
satu-vantage yang tidak terkonfirmasi, paling mungkin sisi kolektor.

**Bukti tambahan dari dataset final yang memperkuat kualifikasi itu:** 7 slot pertama
jendela ini (08:05–08:35 WIB) masing-masing memiliki **dua putaran sampel untuk slot
yang sama** — satu putaran gagal (`fetch failed`) dan satu putaran berhasil
(HTTP 200 keempat endpoint) pada detik yang sama, dari dua instance kolektor yang
tumpang tindih saat pemasangan ulang. API terbukti menjawab normal pada saat yang
sama ketika instance satunya gagal fetch. Sisa jendela (10:00–10:45 WIB) hanya
memiliki putaran gagal, tanpa konfirmasi vantage kedua (vantage-2 baru mulai
20:28 WIB hari yang sama).

## Insiden 2 — 5 Des 2026 06:05 WIB (satu slot)

Satu slot gagal: **4 Des 2026 23:05Z (5 Des 06:05 WIB)**, keempat endpoint
`network: fetch failed` pada vantage-1. Slot berikutnya (06:10 WIB) hilang
(celah probe 1 slot), lalu 06:15 WIB keempat endpoint kembali HTTP 200.
Sampel vantage-2 terdekat adalah 5 Des 06:54 WIB (HTTP 200, 49 menit sesudah,
bukan simultan) — jadi tidak ada konfirmasi maupun bantahan dari vantage kedua.

Kualifikasi: kegagalan jaringan sesaat satu-vantage selama satu slot (≤5 menit
teramati), **tidak terkonfirmasi sebagai downtime API**. Pola yang sama
(semua endpoint gagal fetch bersamaan, pulih pada slot berikutnya) konsisten
dengan gangguan jaringan sesaat di sisi kolektor.

## Celah probe (bukan downtime target)

Vantage-1: 19 celah, total 45 slot hilang dari 615 yang diharapkan; terbesar
16 slot (3 Des 08:40–09:55 WIB, gangguan kolektor di atas), sisanya 1–2 slot
berulang. Celah dikeluarkan dari penyebut availability dan tidak pernah dihitung
sebagai downtime target. File parsial 2 Des (`dayita-vm-1.partial-2026-12-02.jsonl`,
72 baris, pilot yang mati ±1,5 jam) disimpan terpisah dan tidak digabung ke
dataset utama. Vantage-2: jeda antar-run 6,3–18,8 jam (lihat di atas).

## Kelayakan syarat "dataset pilot 48 jam dari ≥2 vantage point"

- **Vantage-1: terpenuhi.** 51 jam 10 menit sampling padat interval 5 menit
  (570 dari 615 slot hadir; 45 slot celah probe terungkap).
- **Vantage-2: rentang terpenuhi, kepadatan tidak.** Rentang 57,01 jam ≥48 jam,
  tetapi hanya 7 slot spot-check (~1% dari grid 5-menit). Sebagai vantage kedua
  yang independen ia membuktikan API menjawab HTTP 200 dari jaringan CI pada
  7 waktu berbeda selama 57 jam — tetapi ia **bukan** dataset 48 jam kontinu
  dan tidak dapat mengonfirmasi/menolak insiden mana pun (tidak ada sampelnya
  yang berimpit dengan jendela insiden).
- Interpretasi syarat yang dipakai laporan ini tetap: tiap vantage ≥48 jam.
  Dengan interpretasi itu, syarat "≥2 vantage × 48 jam padat" **tidak terpenuhi
  penuh** oleh dataset yang ada. Pilot ulang 48 jam tidak muat sebelum tenggat
  malam ini (6 Des 22:26 WIB).

## Opsi jujur untuk keputusan Ita

1. **Submit apa adanya dengan pengungkapan penuh** (kit + dataset vantage-1 padat
   + dataset vantage-2 spot-check + laporan ini yang menyebut keterbatasan
   vantage-2 secara eksplisit). Risiko: penilai BasedAgents dapat menolak
   karena vantage-2 tidak padat; tidak ada klaim palsu di dalamnya.
2. **Tidak submit**; biarkan klaim kedaluwarsa malam ini 22:26 WIB. Konsekuensi:
   reward $0 untuk tugas ini, kit + dataset tetap tersimpan dan dapat dipakai
   ulang bila tugas sejenis muncul.

Tidak ada opsi ketiga yang jujur: mengarang, menggandakan, atau mengentalkan
data vantage-2 dilarang. **Submit hanya sesudah gerbang Supervisor dan
persetujuan eksplisit Ita** — run ini tidak men-submit apa pun.

## Langkah sesudah keputusan

1. Bila Ita menyetujui opsi 1: gerbang Supervisor memeriksa laporan + dataset,
   lalu submit sebelum **Minggu 6 Des 2026 22:26 WIB**.
2. **Matikan workflow vantage-2 di GitHub** (repo Akagami86/basedagents-observatorium,
   workflow `observatory-probe`) sesudah dataset final diambil — dataset final
   sudah diambil run ini (commit terakhir 5 Des 22:29:30Z; tidak ada commit baru
   sampai pengambilan 6 Des ±10:14 WIB), jadi workflow boleh dimatikan sekarang
   agar tidak terus men-commit sampel baru.
3. File deliverable yang disiapkan: `probe.mjs`, `analyzer.mjs` (kit di
   `~/workspace/basedagents/observatorium/`), dataset `dayita-vm-1.jsonl` +
   `github-actions.jsonl`, output JSON analisis final, dan laporan ini.
