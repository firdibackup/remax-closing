// Perkiraan lokasi properti (kecamatan + kota) dari teks alamat closing. Form input tidak punya kolom kecamatan
// (keputusan Firdi 17 Des), jadi ini hanya tebakan dari nama daerah / kawasan yang dikenal. Murni, diuji di area.test.ts.
// shortcut: kamus tangan, kawasan baru tidak terbaca ("Tidak terbaca"); tambah baris di AREAS bila sering muncul.

export type Area = { kecamatan: string; kota: string };

// [kecamatan, kota, kata kunci...]. Urutan penting: kawasan yang lebih spesifik ditulis dulu.
const AREAS: [string, string, ...string[]][] = [
  // Jakarta Barat
  ["Grogol Petamburan", "Jakarta Barat", "grogol petamburan", "grogol", "tanjung duren", "mediterania garden", "royal mediterania", "apl tower", "tomang", "jelambar", "taman anggrek", "central park", "slipi", "wijaya kusuma", "citraland jakarta", "neo soho", "tribeca", "tribeka", "madison", "green central city"],
  ["Palmerah", "Jakarta Barat", "palmerah", "kemanggisan", "kota bambu", "jati pulo"],
  ["Kebon Jeruk", "Jakarta Barat", "kebon jeruk", "kebun jeruk", "kedoya", "taman ratu", "greenville", "green ville", "rich palace", "meruya utara", "duri kepa", "permata hijau residence", "puri mansion"],
  ["Kembangan", "Jakarta Barat", "kembangan", "puri indah", "taman alfa indah", "permata buana", "the windsor", "puri kencana", "meruya", "srengseng", "st moritz", "st. moritz", "new ambassador", "lippo mall puri", "joglo"],
  ["Taman Sari", "Jakarta Barat", "taman sari", "tamansari", "mangga besar", "glodok", "pinangsia", "keagungan", "lucky tower"],
  ["Tambora", "Jakarta Barat", "tambora", "jembatan lima", "angke", "duri", "roa malaka", "pekojan"],
  ["Cengkareng", "Jakarta Barat", "cengkareng", "taman palem", "kapuk", "rawa buaya", "daan mogot", "citra garden", "citra 2", "citra 5", "citra 6", "citra 8"],
  ["Kalideres", "Jakarta Barat", "kalideres", "kali deres", "semanan", "tegal alur", "pegadungan"],
  // Jakarta Utara
  ["Penjaringan", "Jakarta Utara", "pantai indah kapuk", "pik", "pluit", "muara karang", "teluk intan", "penjaringan", "kapuk muara", "golf island", "pantai mutiara", "kamal muara"],
  ["Kelapa Gading", "Jakarta Utara", "kelapa gading", "moi", "pegangsaan dua", "boulevard gading"],
  ["Tanjung Priok", "Jakarta Utara", "tanjung priok", "priok", "sunter", "taman nyiur", "martadinata", "papanggo", "warakas"],
  ["Pademangan", "Jakarta Utara", "pademangan", "ancol", "gunung sahari utara"],
  ["Koja", "Jakarta Utara", "koja", "tugu utara", "rawa badak"],
  ["Cilincing", "Jakarta Utara", "cilincing", "marunda", "semper"],
  // Jakarta Pusat
  ["Tanah Abang", "Jakarta Pusat", "tanah abang", "menara batavia", "bendungan hilir", "benhil", "karet tengsin", "kebon melati", "thamrin city", "petamburan"],
  ["Gambir", "Jakarta Pusat", "gambir", "cideng", "petojo", "harmoni"],
  ["Menteng", "Jakarta Pusat", "menteng", "cikini", "gondangdia", "pegangsaan"],
  ["Kemayoran", "Jakarta Pusat", "kemayoran", "gunung sahari", "springhill", "serdang"],
  ["Sawah Besar", "Jakarta Pusat", "sawah besar", "pasar baru", "karang anyar", "mangga dua"],
  ["Cempaka Putih", "Jakarta Pusat", "cempaka putih", "rawasari"],
  ["Senen", "Jakarta Pusat", "senen", "kramat", "kwitang"],
  ["Johar Baru", "Jakarta Pusat", "johar baru"],
  // Jakarta Selatan
  ["Kebayoran Baru", "Jakarta Selatan", "kebayoran baru", "senopati", "blok m", "gandaria", "senayan", "scbd", "pakubuwono", "melawai", "radio dalam", "kramat pela"],
  ["Kebayoran Lama", "Jakarta Selatan", "kebayoran lama", "permata hijau", "pondok indah", "cipulir", "grogol utara"],
  ["Setiabudi", "Jakarta Selatan", "setiabudi", "setia budi", "kuningan", "karet", "casablanca", "rasuna", "menteng atas", "guntur"],
  ["Mampang Prapatan", "Jakarta Selatan", "mampang", "kemang", "tegal parang"],
  ["Pancoran", "Jakarta Selatan", "pancoran", "kalibata", "duren tiga", "rawajati"],
  ["Tebet", "Jakarta Selatan", "tebet", "manggarai"],
  ["Cilandak", "Jakarta Selatan", "cilandak", "fatmawati", "cipete", "lebak bulus", "pondok labu", "south quarter", "tb simatupang", "simatupang"],
  ["Pasar Minggu", "Jakarta Selatan", "pasar minggu", "royal olive", "ragunan", "jati padang", "pejaten"],
  ["Jagakarsa", "Jakarta Selatan", "jagakarsa", "lenteng agung", "ciganjur", "srengseng sawah"],
  ["Pesanggrahan", "Jakarta Selatan", "pesanggrahan", "bintaro", "ulujami", "petukangan"],
  // Jakarta Timur
  ["Pulo Gadung", "Jakarta Timur", "pulo gadung", "pulogadung", "rawamangun", "pulomas", "kayu putih", "oak tower", "gading icon"],
  ["Cakung", "Jakarta Timur", "cakung", "sedayu city", "jakarta garden city", "jgc", "penggilingan", "pulo gebang"],
  ["Duren Sawit", "Jakarta Timur", "duren sawit", "pondok kelapa", "pondok bambu", "klender"],
  ["Jatinegara", "Jakarta Timur", "jatinegara", "cipinang", "kampung melayu", "bali mester"],
  ["Matraman", "Jakarta Timur", "matraman", "utan kayu", "pal meriam"],
  ["Kramat Jati", "Jakarta Timur", "kramat jati", "cawang", "cililitan"],
  ["Makasar", "Jakarta Timur", "halim", "makasar", "pinang ranti"],
  ["Cipayung", "Jakarta Timur", "cipayung", "bambu apus"],
  ["Ciracas", "Jakarta Timur", "ciracas", "cibubur"],
  ["Pasar Rebo", "Jakarta Timur", "pasar rebo", "kalisari"],
  // Tangerang
  ["Pagedangan", "Kab. Tangerang", "gading serpong", "pagedangan", "summarecon serpong", "scientia", "bsd city", "bsd", "the breeze", "aeon mall"],
  ["Kelapa Dua", "Kab. Tangerang", "kelapa dua", "medang", "lippo karawaci"],
  ["Kosambi", "Kab. Tangerang", "pik 2", "pik2", "tokyo riverside", "kosambi", "dadap", "salembaran"],
  ["Teluknaga", "Kab. Tangerang", "teluknaga", "teluk naga"],
  ["Cikupa", "Kab. Tangerang", "cikupa", "citra raya", "panongan"],
  ["Curug", "Kab. Tangerang", "curug"],
  ["Karawaci", "Kota Tangerang", "karawaci"],
  ["Cipondoh", "Kota Tangerang", "cipondoh", "modernland", "green lake city"],
  ["Benda", "Kota Tangerang", "benda", "bandara soekarno"],
  ["Tangerang", "Kota Tangerang", "batuceper", "cikokol"],
  ["Serpong", "Tangerang Selatan", "serpong", "alam sutera", "alam sutra", "jalur sutera", "saumata", "lengkong", "rawa buntu", "rawabuntu"],
  ["Pondok Aren", "Tangerang Selatan", "bintaro jaya", "bintaro sektor", "pondok aren", "jurang mangu"],
  ["Ciputat", "Tangerang Selatan", "ciputat"],
  ["Pamulang", "Tangerang Selatan", "pamulang"],
  // Bekasi, Depok, Bogor
  ["Bekasi Selatan", "Kota Bekasi", "bekasi selatan", "kemang pratama", "galaxy"],
  ["Bekasi Utara", "Kota Bekasi", "bekasi utara", "summarecon bekasi", "springlake", "spring lake"],
  ["Medan Satria", "Kota Bekasi", "harapan indah", "medan satria"],
  ["Bekasi Barat", "Kota Bekasi", "bekasi barat", "kranji", "jaka sampurna"],
  ["Cikarang", "Kab. Bekasi", "cikarang", "lippo cikarang", "jababeka", "meikarta", "delta mas", "deltamas", "vasanta innopark"],
  ["Tambun", "Kab. Bekasi", "tambun", "grand wisata"],
  ["Depok", "Depok", "depok", "margonda", "cinere"],
  ["Bogor", "Bogor", "bogor", "sentul", "cibinong"],
  // Bali
  ["Kuta Utara", "Kab. Badung", "canggu", "berawa", "pererenan", "umalas", "kerobokan", "kuta utara", "padonan", "tibubeneng", "seseh", "cemagi"],
  ["Kuta", "Kab. Badung", "seminyak", "legian", "kuta"],
  ["Kuta Selatan", "Kab. Badung", "jimbaran", "nusa dua", "uluwatu", "pecatu", "ungasan", "kutuh", "kedonganan", "benoa", "tanjung benoa"],
  ["Mengwi", "Kab. Badung", "mengwi", "munggu", "dalung", "buduk"],
  ["Ubud", "Kab. Gianyar", "ubud"],
  ["Gianyar", "Kab. Gianyar", "gianyar", "sukawati", "ketewel", "keramas"],
  ["Tabanan", "Kab. Tabanan", "tabanan", "kediri tabanan", "nyanyi", "tanah lot"],
  ["Denpasar Selatan", "Denpasar", "sanur", "renon", "denpasar selatan", "sidakarya", "panjer", "pedungan"],
  ["Denpasar Barat", "Denpasar", "denpasar barat", "teuku umar", "pemecutan", "padangsambian", "monang maning"],
  ["Denpasar Utara", "Denpasar", "denpasar utara", "peguyangan", "ubung"],
  ["Denpasar Timur", "Denpasar", "denpasar timur", "kesiman", "penatih"],
  ["Banyuwangi", "Kab. Banyuwangi", "banyuwangi"],
  // Jawa Timur, Jawa Barat, Jawa Tengah
  ["Sambikerep", "Surabaya", "citraland surabaya", "citraland", "sambikerep"],
  
  ["Dukuh Pakis", "Surabaya", "dukuh pakis"],
  ["Wiyung", "Surabaya", "wiyung", "babatan"],
  ["Mulyorejo", "Surabaya", "mulyorejo", "kenjeran", "pakuwon city", "east coast"],
  ["Sukolilo", "Surabaya", "sukolilo", "keputih", "galaxy mall"],
  ["Rungkut", "Surabaya", "rungkut", "penjaringan sari"],
  ["Sidoarjo", "Sidoarjo", "sidoarjo", "waru", "sedati"],
  ["Gresik", "Gresik", "gresik"],
  ["Bandung", "Bandung", "bandung", "dago", "setiabudhi", "pasteur", "buah batu", "antapani", "arcamanik"],
  ["Purwokerto", "Banyumas", "purwokerto", "banyumas"],
];

// Tanpa nama kecamatan, nama kota di alamat tetap dipakai (kecamatan = "?").
const CITIES: [string, ...string[]][] = [
  ["Jakarta Barat", "jakarta barat", "jakbar", "jakara barat"], ["Jakarta Utara", "jakarta utara", "jakut"], ["Jakarta Pusat", "jakarta pusat", "jakpus"],
  ["Jakarta Selatan", "jakarta selatan", "jaksel"], ["Jakarta Timur", "jakarta timur", "jaktim"], ["Tangerang Selatan", "tangerang selatan", "tangsel"],
  ["Kota Tangerang", "kota tangerang"], ["Kab. Tangerang", "tangerang"], ["Kota Bekasi", "kota bekasi", "bekasi"], ["Surabaya", "surabaya"],
  ["Denpasar", "denpasar"], ["Kab. Badung", "badung"], ["Bandung", "bandung"], ["Jember", "jember"],
];
export const UNKNOWN_KEC = "?";

const norm = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim()} `;
const ENTRIES = AREAS.flatMap(([kecamatan, kota, ...keys]) => keys.map((k) => ({ key: norm(k), area: { kecamatan, kota } })))
  .sort((a, b) => b.key.length - a.key.length); // kata kunci terpanjang menang ("pik 2" sebelum "pik", "pakuwon city" sebelum "pakuwon")

// Kecamatan dari teks alamat; null kalau tidak ada nama daerah yang dikenal.
export function guessArea(alamat: string | null | undefined): Area | null {
  if (!alamat) return null;
  const text = norm(alamat);
  const hit = ENTRIES.find((e) => text.includes(e.key))?.area;
  if (hit) return hit;
  const kota = CITIES.find(([, ...keys]) => keys.some((k) => text.includes(norm(k))))?.[0];
  return kota ? { kecamatan: UNKNOWN_KEC, kota } : null;
}

export const UNKNOWN_AREA = "Tidak terbaca";
export type AreaSum = { kecamatan: string; kota: string; count: number; gc: number; jual: number };

// Ringkasan per kecamatan (perkiraan). jual = transaksi jual (P/S/R bukan R).
export function areaSums(lines: { alamat: string | null; komisi_gross: number | string; psr: string | null }[]): AreaSum[] {
  const by = new Map<string, AreaSum>();
  for (const l of lines) {
    const a = guessArea(l.alamat);
    const k = a ? `${a.kota}|${a.kecamatan}` : UNKNOWN_AREA;
    const cur = by.get(k) ?? { kecamatan: a?.kecamatan ?? UNKNOWN_AREA, kota: a?.kota ?? "", count: 0, gc: 0, jual: 0 };
    by.set(k, { ...cur, count: cur.count + 1, gc: cur.gc + (Number(l.komisi_gross) || 0), jual: cur.jual + ((l.psr ?? "").trim().toUpperCase() === "R" ? 0 : 1) });
  }
  return [...by.values()].sort((a, b) => Number(a.kecamatan === UNKNOWN_AREA) - Number(b.kecamatan === UNKNOWN_AREA) || b.gc - a.gc);
}
