export type ExplanationDisplayMode = 'TOGGLE' | 'AUTO_AFTER_ANSWER' | 'HIDDEN';

export interface NadiaQuizQuestion {
  id: string;
  topic: string;
  questionText: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  explanationMode: ExplanationDisplayMode;
  points: number;
  timeLimitSec: number; // 0 = tanpa batas waktu
}

export type DeckTimerRule = 'GLOBAL' | 'PER_QUESTION';

export interface NadiaQuizDeck {
  title: string;
  subtitle: string;
  defaultTimeSec: number; // 0 = tanpa batas waktu
  timerRule: DeckTimerRule;
  questionsPerStudent: number; // default 15
  questions: NadiaQuizQuestion[];
  updatedAtMs: number;
}

export const EXPLANATION_MODE_LABELS: Record<
  ExplanationDisplayMode,
  { label: string; shortLabel: string; description: string }
> = {
  TOGGLE: {
    label: 'Tombol Lihat Penjelasan',
    shortLabel: 'Tombol Lihat',
    description: 'Menampilkan tombol "Lihat Penjelasan" agar bisa dibuka/tutup kapan saja.',
  },
  AUTO_AFTER_ANSWER: {
    label: 'Otomatis Setelah Dijawab',
    shortLabel: 'Otomatis',
    description: 'Penjelasan langsung terbuka otomatis setelah jawaban dipilih.',
  },
  HIDDEN: {
    label: 'Sembunyikan Saat Kuis',
    shortLabel: 'Disembunyikan',
    description: 'Panel dan tombol penjelasan disembunyikan saat sesi kuis berlangsung.',
  },
};

export const DEFAULT_NADIA_QUESTIONS: NadiaQuizQuestion[] = [
  // =========================================================================
  // KELOMPOK 1–5: Asbabun Nuzul -> Kaidah Ushuliyah -> Sebab Nuzul -> Madaniyah -> Tujuh Huruf
  // =========================================================================
  {
    id: 'nadia_q_01',
    topic: 'Asbabun Nuzul',
    questionText: 'Secara definisi Asbabun Nuzul adalah?',
    options: [
      'Turunnya seluruh Al-Qur’an ke langit dunia sekaligus',
      'Sesuatu yang dikarenakannya Al-Qur’an diturunkan, sebagai penjelas terhadap apa yang terjadi, baik berupa peristiwa maupun pertanyaan',
      'Kumpulan kisah nabi-nabi terdahulu dalam Al-Qur’an',
      'Perubahan urutan surat dalam mushaf Utsmani',
    ],
    correctIndex: 1,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },
  {
    id: 'nadia_q_02',
    topic: 'Kaidah Ushuliyah',
    questionText:
      'Dalam ilmu tafsir dan Ulumul Qur’an, kaidah al-‘ibrah bikhushush as-sabab la bi ‘umum al-lafzhi memiliki arti bahwa...',
    options: [
      'Suatu ayat hanya berlaku bagi orang yang menjadi penyebab turunnya ayat tersebut',
      'Makna umum pada redaksi ayat tetap berlaku bagi seluruh umat manusia meskipun sebab turunnya bersifat khusus',
      'Sebab turunnya ayat harus diutamakan daripada makna kata-kata di dalam ayat',
      'Ayat yang memiliki sebab khusus tidak dapat dijadikan dasar hukum di masa modern',
    ],
    correctIndex: 1,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },
  {
    id: 'nadia_q_03',
    topic: 'Sebab Turunnya Ayat (Redaksi)',
    questionText:
      'Redaksi Asbab An-Nuzul, bentuk redaksi pertama yang menjadi pernyataan tegas dan jelas mengenai sebab turunnya ayat adalah...',
    options: [
      'Perawi hanya membacakan ayat tanpa menyebutkan peristiwa atau pertanyaan sebelumnya',
      'Perawi mengatakan "Asbab an-nuzul ayat ini adalah begini" atau menggunakan fa’ ta’qibiyah (kira-kira seperti "maka, turunlah ayat ini") setelah menyebutkan peristiwa',
      'Perawi menggunakan kata "ayat ini diturunkan mengenai..." yang bisa bermakna penjelasan hukum saja',
      'Perawi menyimpulkan hukum ayat menggunakan dalil qiyas tanpa melihat peristiwa khusus',
    ],
    correctIndex: 1,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },
  {
    id: 'nadia_q_04',
    topic: 'Karakteristik Ayat Madaniyah',
    questionText:
      'Berikut ini yang merupakan karakteristik ayat-ayat Madaniyah adalah...',
    options: [
      'Setiap surat yang disebutkan " كَلَّا "',
      'Setiap surat yang membahas para Nabi dan umat terdahulu.',
      'Setiap surah yang membahas perdebatan dengan Ahlul kitab.',
      'Setiap surat yang terkandung di dalamnya ayat sajdah.',
    ],
    correctIndex: 2,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },
  {
    id: 'nadia_q_05',
    topic: 'Tujuh Huruf (Sab‘atu Ahruf)',
    questionText:
      'Berikut ini yang bukan termasuk bahasa (dialek) asal tujuh huruf (sab‘atu ahruf) adalah...',
    options: [
      'Quraisy, Hudzail, Tamim.',
      'Quraisy, Saqif, Tamim.',
      'Yaman, Kinanah, Khuza’ah.',
      'Hudzail, Hawazin, Saqif.',
    ],
    correctIndex: 2,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },

  // =========================================================================
  // KELOMPOK 6–10: Manfaat Asbabun Nuzul -> Sebab Nuzul -> Pengumpulan -> Makkiyah -> Tujuh Huruf
  // =========================================================================
  {
    id: 'nadia_q_06',
    topic: 'Manfaat Asbabun Nuzul',
    questionText: 'Salah satu manfaat utama mengetahui Asbabun Nuzul adalah?',
    options: [
      'Menentukan jumlah huruf dan bacaan tajwid pada setiap ayat yang turun',
      'Menghapus seluruh hukum syariat yang berlaku sebelum ayat tersebut diturunkan',
      'Mengetahui hikmah pemberlakuan suatu hukum dan perhatian syariat terhadap kemaslahatan umum',
      'Mengubah makna redaksi ayat yang bersifat umum menjadi tidak berlaku lagi bagi umat Islam',
    ],
    correctIndex: 2,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },
  {
    id: 'nadia_q_07',
    topic: 'Sebab Turunnya Ayat',
    questionText:
      'Sebuah fenomena di mana ada beberapa ayat Al-Qur’an baik yang berada di surat yang sama maupun berbeda turun untuk merespons satu peristiwa atau pertanyaan yang sama. Ini merupakan penjelasan dari?',
    options: [
      'Ayat lebih dulu turun daripada hukum',
      'Turunnya ayat terkait 1 orang',
      'Turunnya beberapa ayat karena sebab yang sama/satu sebab',
      'Turunnya ayat terkait banyak orang',
    ],
    correctIndex: 2,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },
  {
    id: 'nadia_q_08',
    topic: 'Pengumpulan Al-Qur’an Masa Nabi SAW',
    questionText:
      'Bagaimana ayat Al-Qur’an turun? Dan bagaimana orang Arab menghafal Al-Qur’an padahal kebanyakan dari mereka tidak bisa baca tulis?',
    options: [
      'Langsung turun 1 halaman Al-Qur’an dan orang Arab menghafal Al-Qur’an dengan dihafal di dalam dada dan dipahami di hati',
      'Kadang beberapa ayat hingga 10 ayat sekaligus, terkadang turun hanya 1 ayat tersendiri dan orang Arab menghafal Al-Qur’an dengan dihafal di dalam dada dan dipahami di hati',
      'Kadang beberapa ayat hingga 10 ayat sekaligus, terkadang turun hanya 1 ayat tersendiri dan orang Arab menghafalnya dengan membaca ayat-ayat Al-Qur’an yang ditulis Rasulullah SAW',
      'Langsung turun 1 halaman Al-Qur’an dan orang Arab menghafalnya dengan membaca ayat-ayat Al-Qur’an yang ditulis Rasulullah SAW',
    ],
    correctIndex: 1,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },
  {
    id: 'nadia_q_09',
    topic: 'Ayat-Ayat Makkiyah',
    questionText:
      'Berikut ini yang bukan termasuk pengertian ayat-ayat Makkiyah menurut para ulama adalah...',
    options: [
      'Sesuatu (ayat atau surat) yang diturunkan sebelum terjadinya hijrah Nabi ke Madinah.',
      'Ayat atau surat yang diturunkan di Makkah.',
      'Ayat atau surat yang ditujukan untuk ahli Makkah.',
      'Ayat-ayat yang diturunkan setelah hijrah, meskipun diturunkan di Makkah.',
    ],
    correctIndex: 3,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },
  {
    id: 'nadia_q_10',
    topic: 'Tujuh Huruf & Qira’at',
    questionText:
      'Siapakah sahabat yang membuat Umar bin Khattab marah karena perbedaan bacaan dalam Surah Al-Furqan?',
    options: [
      'Hisyam bin Hakim',
      'Hisyam bin al-Ash',
      'Said bin Zaid',
      'Zaid bin Tsabit',
    ],
    correctIndex: 0,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },

  // =========================================================================
  // KELOMPOK 11–15: Sebab Nuzul -> Penulisan Nabi -> Abu Bakar -> Makkiyah -> Qira’at
  // =========================================================================
  {
    id: 'nadia_q_11',
    topic: 'Sebab Turunnya Ayat',
    questionText:
      'Satu orang sahabat dapat dikaitkan dengan beberapa peristiwa yang berbeda, yang masing-masing memiliki hubungan dengan turunnya ayat. Ini merupakan penjelasan dari?',
    options: [
      'Ayat lebih dulu turun daripada hukum',
      'Turunnya ayat terkait 1 orang',
      'Turunnya beberapa ayat karena sebab yang sama/satu sebab',
      'Turunnya ayat terkait banyak orang',
    ],
    correctIndex: 1,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },
  {
    id: 'nadia_q_12',
    topic: 'Penulisan Al-Qur’an Masa Nabi SAW',
    questionText:
      'Siapa saja 4 sahabat Rasulullah SAW yang ditunjuk menuliskan Al-Qur’an?',
    options: [
      'Ali bin Abi Thalib, Abu Bakar Ash-Shiddiq, Umar bin Khattab, Utsman bin Affan',
      'Zaid bin Tsabit, Ali bin Abi Thalib, Utsman bin Affan, Abu Darda',
      'Abu Darda, Zaid bin Tsabit, Mu’awiyah bin Abi Sufyan, Utsman bin Affan',
      'Ali bin Abi Thalib, Zaid bin Tsabit, Mu’awiyah bin Abi Sufyan, Ubay bin Ka’ab',
    ],
    correctIndex: 3,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },
  {
    id: 'nadia_q_13',
    topic: 'Pengumpulan Masa Abu Bakar',
    questionText:
      'Masa pembukuan Al-Qur’an terjadi pada masa Abu Bakar yang dicetuskan oleh Umar bin Khattab. Apa yang menjadi sebab alasan Umar bin Khattab mendesak Abu Bakar segera membukukannya?',
    options: [
      'Terjadinya Perang Yamamah sehingga 70 penghafal Al-Qur’an dari kalangan sahabat mati syahid dalam peperangan ini. Umar khawatir semakin banyak penghafal Al-Qur’an yang gugur akan banyak Al-Qur’an yang hilang.',
      'Adanya perbedaan pendapat di kalangan sahabat mengenai susunan surah dan ayat Al-Qur’an sehingga Umar bin Khattab mengusulkan pembukuan untuk menyatukan pendapat mereka.',
      'Banyaknya kaum muslimin yang mulai meninggalkan kebiasaan membaca dan menghafal Al-Qur’an setelah Rasulullah SAW wafat sehingga diperlukan pembukuan sebagai pedoman umat Islam.',
      'Adanya perintah langsung dari Rasulullah SAW sebelum wafat agar Abu Bakar segera mengumpulkan seluruh ayat Al-Qur’an ke dalam satu mushaf.',
    ],
    correctIndex: 0,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },
  {
    id: 'nadia_q_14',
    topic: 'Karakteristik Ayat Makkiyah',
    questionText:
      'Berikut ini yang merupakan karakteristik ayat-ayat Makkiyah adalah...',
    options: [
      'Setiap surah yang membahas perdebatan dengan Ahlul kitab',
      'Setiap surah yang menyebutkan kemunafikan, kecuali surat Al-‘Ankabut',
      'Setiap surah yang terkandung kewajiban Hudud',
      'Setiap surat yang membahas para Nabi dan umat terdahulu',
    ],
    correctIndex: 3,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },
  {
    id: 'nadia_q_15',
    topic: 'Ilmu Qira’at',
    questionText:
      'Qira’at apa yang menjadi standar bacaan Al-Qur’an umat Islam di Indonesia saat ini?',
    options: [
      'Qira’at Nafi’ riwayat Warsy.',
      'Qira’at ‘Ashim riwayat Hafs.',
      'Qira’at Ibnu Katsir riwayat al-Bazzi.',
      'Qira’at Abu ‘Amr riwayat ad-Duri.',
    ],
    correctIndex: 1,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },

  // =========================================================================
  // KELOMPOK 16–20: Ayat Mendahului Hukum -> Masa Nabi -> Abu Bakar -> Pembagian Surat -> Rasm Utsmani
  // =========================================================================
  {
    id: 'nadia_q_16',
    topic: 'Sebab Turunnya Ayat',
    questionText:
      'Ayat Al-Qur’an yang sudah diturunkan terlebih dahulu, tetapi hukum atau pelaksanaannya baru berlaku atau dijelaskan secara pasti di kemudian hari. Ini merupakan penjelasan dari?',
    options: [
      'Ayat lebih dulu turun daripada hukum',
      'Turunnya ayat terkait 1 orang',
      'Turunnya beberapa ayat karena sebab yang sama/satu sebab',
      'Turunnya ayat terkait banyak orang',
    ],
    correctIndex: 0,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },
  {
    id: 'nadia_q_17',
    topic: 'Pengumpulan Al-Qur’an Masa Nabi SAW',
    questionText: 'Bagaimana kondisi Al-Qur’an pada masa Rasulullah SAW?',
    options: [
      'Al-Qur’an sudah disatukan menjadi 1 mushaf walaupun ayat-ayat Al-Qur’an masih terus turun. Penulisannya sesuai urutan turunnya ayat dan surah secara rapi, dan ayat demi ayat ditulis setelah turun sesuai petunjuk Rasulullah SAW.',
      'Al-Qur’an belum disatukan menjadi 1 mushaf karena ayat-ayat Al-Qur’an masih terus turun. Penulisannya tidak sesuai urutan turunnya ayat dan surah secara rapi, tapi ayat demi ayat ditulis setelah turun sesuai petunjuk Rasulullah SAW.',
      'Al-Qur’an belum disatukan menjadi 1 mushaf karena ayat-ayat Al-Qur’an masih terus turun. Penulisannya sesuai urutan turunnya ayat dan surah secara rapi, dan ayat demi ayat ditulis setelah turun sesuai petunjuk Rasulullah SAW.',
      'Al-Qur’an sudah disatukan menjadi 1 mushaf walaupun ayat-ayat Al-Qur’an masih terus turun. Penulisannya tidak sesuai urutan turunnya ayat dan surah secara rapi, tapi ayat demi ayat ditulis setelah turun sesuai petunjuk Rasulullah SAW.',
    ],
    correctIndex: 1,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },
  {
    id: 'nadia_q_18',
    topic: 'Pengumpulan Masa Abu Bakar',
    questionText:
      'Bagaimana Abu Bakar mengumpulkan Al-Qur’an padahal tulisan ayat-ayat Al-Qur’an masih terpencar-pencar?',
    options: [
      'Abu Bakar memerintahkan Zaid bin Tsabit untuk mengumpulkan ayat-ayat Al-Qur’an berdasarkan urutan surah yang beliau ketahui.',
      'Abu Bakar memerintahkan seluruh sahabat menuliskan ayat-ayat dan surah-surah Al-Qur’an berdasarkan hafalan masing-masing.',
      'Abu Bakar memerintahkan Zaid bin Tsabit mengumpulkannya dalam satu mushaf dengan ayat-ayat dan surah-surah tersusun rapi, ditulis dengan sangat teliti mencakup 7 dialek bahasa yang dengannya Al-Qur’an diturunkan.',
      'Abu Bakar mengumpulkan seluruh lembaran Al-Qur’an kemudian menyusunnya berdasarkan urutan turunnya wahyu, mulai dari surah yang pertama kali diturunkan.',
    ],
    correctIndex: 2,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },
  {
    id: 'nadia_q_19',
    topic: 'Pembagian Surat Al-Qur’an',
    questionText:
      'Berikut yang bukan termasuk pembagian dari surat-surat Al-Qur’an adalah…',
    options: ['Al-Mi’un.', 'Al-Matsani.', 'Al-Mufashal.', 'Al-Muqayyad.'],
    correctIndex: 3,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },
  {
    id: 'nadia_q_20',
    topic: 'Rasm Utsmani (Mushaf Utsmani)',
    questionText:
      'Berikut sahabat yang diperintahkan oleh Khalifah Utsman bin Affan untuk menyalin kembali mushaf, kecuali…',
    options: [
      'Zaid bin Tsabit.',
      'Sa’id bin al-‘As.',
      'Abdullah bin Mas’ud.',
      'Abdurrahman bin al-Harits bin Hisyam.',
    ],
    correctIndex: 2,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },

  // =========================================================================
  // KELOMPOK 21–25: Sebab Turunnya Ayat -> Pengumpulan Utsman -> Tartib Ayat -> Sejarah Harakat
  // =========================================================================
  {
    id: 'nadia_q_21',
    topic: 'Sebab Turunnya Ayat',
    questionText:
      'Suatu ketika, Ummu Salamah bertanya kepada Rasulullah SAW: "Ya Rasulullah, mengapa aku tidak mendengar Allah menyebut kaum perempuan dalam urusan hijrah sebagaimana Dia menyebut kaum laki-laki?" Pertanyaan ini adalah satu sebab (satu peristiwa). Lalu Allah SWT merespon dengan menurunkan tiga ayat berbeda di surat yang berbeda pula. Di bawah ini yang mana salah satu ayat yang berkaitan dengan jawaban dari keresahan Ummu Salamah?',
    options: [
      '“...Mereka (para perempuan) mempunyai hak seimbang dengan kewajibannya menurut cara yang patut. Akan tetapi, para suami mempunyai kelebihan atas mereka. Allah Mahaperkasa lagi Mahabijaksana.” (QS. Al-Baqarah: 228)',
      '“Dan janganlah kamu iri hati terhadap karunia yang telah dilebihkan Allah kepada sebagian kamu atas sebagian yang lain. (Karena) bagi laki-laki ada bagian dari apa yang mereka usahakan, dan bagi perempuan (pun) ada bagian dari apa yang mereka usahakan. Mohonlah kepada Allah sebagian dari karunia-Nya. Sungguh, Allah Maha Mengetahui segala sesuatu.” (QS. An-Nisa’: 32)',
      '“Laki-laki (suami) adalah penanggung jawab atas para perempuan (istri) karena Allah telah melebihkan sebagian mereka (laki-laki) atas sebagian yang lain (perempuan) dan karena mereka (laki-laki) telah menafkahkan sebagian dari hartanya.” (QS. An-Nisa’: 34)',
      '“Wahai manusia! Sungguh, Kami telah menciptakan kamu dari seorang laki-laki dan seorang perempuan, kemudian Kami jadikan kamu berbangsa-bangsa dan bersuku-suku agar kamu saling mengenal...” (QS. Al-Hujurat: 11)',
    ],
    correctIndex: 1,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },
  {
    id: 'nadia_q_22',
    topic: 'Pengumpulan Masa Utsman bin Affan',
    questionText:
      'Apa yang melatarbelakangi keputusan Utsman bin Affan menjadikan bacaan Al-Qur’an satu dialek saja yaitu bahasa Quraisy?',
    options: [
      'Banyaknya penghafal Al-Qur’an yang meninggal dalam peperangan sehingga bacaan Al-Qur’an mulai berkurang.',
      'Terjadinya perselisihan di antara kaum muslimin mengenai bentuk-bentuk qiraah yang mereka gunakan.',
      'Adanya perbedaan pendapat para sahabat mengenai penulisan ayat-ayat Al-Qur’an dalam satu mushaf.',
      'Banyaknya kaum muslimin yang belum mengetahui susunan surah dalam Al-Qur’an.',
    ],
    correctIndex: 1,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },
  {
    id: 'nadia_q_23',
    topic: 'Pengumpulan Masa Utsman bin Affan',
    questionText:
      'Apa tindakan Utsman bin Affan agar Al-Qur’an menjadi satu dialek?',
    options: [
      'Beliau memerintahkan untuk meminjam lembaran Al-Qur’an kepada Hafshah binti Umar, lalu memerintahkan empat sahabat menyalinnya menjadi beberapa mushaf dengan menggunakan enam dialek bahasa, kemudian mushaf dikirim ke setiap wilayah.',
      'Beliau memerintahkan untuk meminjam lembaran-lembaran Al-Qur’an yang dikumpulkan pada masa Khalifah Abu Bakar kepada Hafshah binti Umar, lalu memerintahkan 4 sahabat untuk menyalinnya menjadi beberapa mushaf dengan 1 dialek yaitu bahasa Quraisy dan setelah itu mushaf dikirim ke setiap satu wilayah. Kemudian beliau memerintahkan untuk membakar mushaf lainnya.',
      'Beliau memerintahkan untuk meminjam lembaran Al-Qur’an kepada Hafshah binti Umar, lalu memerintahkan empat sahabat menyalinnya menjadi satu mushaf dengan menggunakan bahasa Quraisy, kemudian seluruh mushaf dikumpulkan kembali di Madinah.',
      'Beliau memerintahkan untuk meminjam lembaran Al-Qur’an kepada Hafshah binti Umar, lalu memerintahkan empat sahabat menyalinnya menjadi beberapa mushaf dengan menggunakan dialek masing-masing wilayah, kemudian mushaf lainnya tetap disimpan dan tidak dibakar.',
    ],
    correctIndex: 1,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },
  {
    id: 'nadia_q_24',
    topic: 'Penyusunan Ayat (Tartib al-Ayat)',
    questionText:
      'Penempatan secara tertib urutan ayat-ayat Al-Qur’an bersifat?',
    options: [
      'Ijtihadi yaitu disusun oleh panitia penulisan mushaf pada masa Khalifah Utsman bin Affan.',
      'Tauqifi yaitu ditetapkan langsung oleh Nabi Muhammad saw. berdasarkan petunjuk Malaikat Jibril.',
      'Tarikhi yaitu disusun secara kronologis berdasarkan urutan turunnya wahyu dari awal hingga akhir.',
      'Qiyasi yaitu disusun berdasarkan panjang dan pendeknya redaksi setiap ayat.',
    ],
    correctIndex: 1,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },
  {
    id: 'nadia_q_25',
    topic: 'Rasm Utsmani & Penulisan Al-Qur’an',
    questionText:
      'Siapakah tokoh yang menurut riwayat diperintahkan oleh Khalifah Ali bin Abi Thalib untuk meletakkan dasar ilmu nahwu dan dikenal sebagai pelopor pemberian tanda harakat pada Al-Qur’an?',
    options: [
      'Hisyam bin Hakim',
      'Abu al-Aswad ad-Du’ali',
      'Abu Musa al-Asy’ari',
      'Khalid bin Walid',
    ],
    correctIndex: 1,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },

  // =========================================================================
  // KELOMPOK 26–27: Lanjutan Sisa Soal di File (Sebab Turunnya Ayat -> Pengumpulan Utsman)
  // =========================================================================
  {
    id: 'nadia_q_26',
    topic: 'Sebab Turunnya Ayat',
    questionText:
      'Sa’ad bin Abi Waqos adalah termasuk sahabat golongan awal yang memeluk Islam. Ia menghadapi ujian keimanan dan hubungannya pada sang ibu, ketika ibunya bersumpah untuk tidak makan dan minum sampai anaknya meninggalkan ajaran Rasulullah SAW. Kisah ini termasuk turunnya beberapa ayat terkait 1 orang. Pilihan di bawah ayat yang mana berkaitan dengan kisah ini?',
    options: [
      '“...Janganlah kamu menyembah selain Allah, dan berbuatbaiklah kepada kedua orang tua, kerabat, anak-anak yatim, dan orang-orang miskin...” (QS. Al-Baqarah: 83)',
      '“Tuhanmu telah memerintahkan agar kamu jangan menyembah selain Dia dan hendaklah berbuat baik kepada ibu bapak...” (QS. Al-Isra’: 23)',
      '“Kami wasiatkan kepada manusia agar berbuat baik kepada kedua orang tuanya. Ibunya telah mengandungnya dengan susah payah dan melahirkannya dengan susah payah (pula)...” (QS. Al-Ahqaf: 15)',
      '“Dan jika keduanya memaksamu untuk mempersekutukan Aku dengan sesuatu yang engkau tidak mempunyai ilmu tentang itu, maka janganlah engkau menaati keduanya, dan pergaulilah keduanya di dunia dengan baik...” (QS. Luqman: 15)',
    ],
    correctIndex: 3,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },
  {
    id: 'nadia_q_27',
    topic: 'Pengumpulan Masa Utsman bin Affan',
    questionText:
      'Apa alasan Utsman bin Affan memerintahkan agar lembaran atau mushaf lain selain mushaf yang telah disalin dibakar?',
    options: [
      'Karena lembaran-lembaran tersebut sudah tidak dapat digunakan untuk membaca Al-Qur’an.',
      'Karena seluruh lembaran tersebut dianggap tidak memiliki kesesuaian dengan wahyu yang diturunkan.',
      'Karena Utsman ingin menghilangkan seluruh bentuk tulisan Al-Qur’an yang dimiliki para sahabat.',
      'Agar kaum muslimin bersatu di atas satu mushaf dan tidak terjadi perpecahan dalam bacaan Al-Qur’an.',
    ],
    correctIndex: 3,
    explanation: '',
    explanationMode: 'TOGGLE',
    points: 100,
    timeLimitSec: 30,
  },
];

export function createDefaultNadiaQuizDeck(): NadiaQuizDeck {
  return {
    title: 'Quizizz Review Materi Ulumul Qur’an II',
    subtitle: 'Kelompok 12 · STIU Darul Hikmah',
    defaultTimeSec: 30,
    timerRule: 'GLOBAL',
    questionsPerStudent: 15,
    questions: DEFAULT_NADIA_QUESTIONS.map((q) => ({
      ...q,
      options: [...q.options],
    })),
    updatedAtMs: Date.now(),
  };
}

export function sanitizeNadiaQuizDeck(raw: unknown): NadiaQuizDeck {
  const fallback = createDefaultNadiaQuizDeck();
  if (!raw || typeof raw !== 'object') return fallback;
  const obj = raw as Record<string, unknown>;

  const title =
    typeof obj.title === 'string' && obj.title.trim().length > 0
      ? obj.title.trim().slice(0, 120)
      : fallback.title;
  const subtitle =
    typeof obj.subtitle === 'string' && obj.subtitle.trim().length > 0
      ? obj.subtitle.trim().slice(0, 140)
      : fallback.subtitle;
  const rawDefaultTime = Number(obj.defaultTimeSec);
  const defaultTimeSec =
    Number.isFinite(rawDefaultTime) && rawDefaultTime >= 0 && rawDefaultTime <= 600
      ? Math.round(rawDefaultTime)
      : 30;
  const timerRule: DeckTimerRule =
    obj.timerRule === 'PER_QUESTION' ? 'PER_QUESTION' : 'GLOBAL';
  const rawPerStudent = Number(obj.questionsPerStudent);
  const questionsPerStudent =
    Number.isFinite(rawPerStudent) && rawPerStudent >= 1 && rawPerStudent <= 100
      ? Math.round(rawPerStudent)
      : 15;

  const rawQuestions = Array.isArray(obj.questions) ? obj.questions : fallback.questions;
  const questions: NadiaQuizQuestion[] = [];

  for (let i = 0; i < rawQuestions.length; i += 1) {
    const item = rawQuestions[i];
    if (!item || typeof item !== 'object') continue;
    const q = item as Record<string, unknown>;

    const rawOptions = Array.isArray(q.options)
      ? q.options.filter((o): o is string => typeof o === 'string').slice(0, 6)
      : [];
    const options =
      rawOptions.length >= 2
        ? rawOptions
        : ['Pilihan A', 'Pilihan B', 'Pilihan C', 'Pilihan D'];

    const rawCorrect = Number(q.correctIndex);
    const correctIndex =
      Number.isInteger(rawCorrect) && rawCorrect >= 0 && rawCorrect < options.length
        ? rawCorrect
        : 0;

    const rawMode = q.explanationMode;
    const explanationMode: ExplanationDisplayMode =
      rawMode === 'AUTO_AFTER_ANSWER' || rawMode === 'HIDDEN' || rawMode === 'TOGGLE'
        ? rawMode
        : 'TOGGLE';

    const rawPoints = Number(q.points);
    const points =
      Number.isFinite(rawPoints) && rawPoints > 0 && rawPoints <= 1000
        ? Math.round(rawPoints)
        : 100;

    const rawTime = Number(q.timeLimitSec);
    const timeLimitSec =
      Number.isFinite(rawTime) && rawTime >= 0 && rawTime <= 600
        ? Math.round(rawTime)
        : defaultTimeSec;

    questions.push({
      id:
        typeof q.id === 'string' && q.id.trim().length > 0
          ? q.id.trim().slice(0, 80)
          : `q_${Date.now()}_${i + 1}`,
      topic:
        typeof q.topic === 'string' && q.topic.trim().length > 0
          ? q.topic.trim().slice(0, 80)
          : 'Ulumul Qur’an II',
      questionText:
        typeof q.questionText === 'string' ? q.questionText : `Pertanyaan ${i + 1}`,
      options,
      correctIndex,
      explanation: typeof q.explanation === 'string' ? q.explanation : '',
      explanationMode,
      points,
      timeLimitSec,
    });
  }

  return {
    title,
    subtitle,
    defaultTimeSec,
    timerRule,
    questionsPerStudent,
    questions: questions.length > 0 ? questions : fallback.questions,
    updatedAtMs:
      typeof obj.updatedAtMs === 'number' && Number.isFinite(obj.updatedAtMs)
        ? obj.updatedAtMs
        : Date.now(),
  };
}
