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

export interface NadiaQuizDeck {
  title: string;
  subtitle: string;
  defaultTimeSec: number; // 0 = tanpa batas waktu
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
  {
    id: 'nadia_q_01',
    topic: 'Asbabun Nuzul',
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
    id: 'nadia_q_02',
    topic: 'Asbabun Nuzul',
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
    id: 'nadia_q_03',
    topic: 'Asbabun Nuzul',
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
    id: 'nadia_q_04',
    topic: 'Asbabun Nuzul',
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
    id: 'nadia_q_05',
    topic: 'Asbabun Nuzul',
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
    id: 'nadia_q_06',
    topic: 'Turunnya & Penulisan Al-Qur’an',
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
    id: 'nadia_q_07',
    topic: 'Pengumpulan Al-Qur’an',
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
    id: 'nadia_q_08',
    topic: 'Pengumpulan Al-Qur’an',
    questionText:
      'Bagaimana kondisi Al-Qur’an pada masa Rasulullah SAW?',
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
    id: 'nadia_q_09',
    topic: 'Pengumpulan Al-Qur’an',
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
    id: 'nadia_q_10',
    topic: 'Pengumpulan Al-Qur’an',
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
    id: 'nadia_q_11',
    topic: 'Pengumpulan & Tujuh Huruf',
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
    id: 'nadia_q_12',
    topic: 'Pengumpulan & Tujuh Huruf',
    questionText:
      'Apa tindakan Utsman bin Affan agar Al-Qur’an menjadi satu dialek?',
    options: [
      'Beliau memerintahkan untuk meminjam lembaran Al-Qur’an kepada Hafshah binti Umar, lalu memerintahkan empat sahabat menyalinnya menjadi beberapa mushaf dengan menggunakan enam dialek bahasa, kemudian mushaf dikirim ke setiap wilayah.',
      'Beliau memerintahkan untuk meminjam lembaran-lembaran Al-Qur’an yang dikumpulkan pada masa Khalifah Abu Bakar kepada Hafshah binti Umar, lalu memerintahkan 4 sahabat untuk menyalinnya menjadi beberapa mushaf dengan 1 dialek yaitu bahasa Quraisy dan setelah itu mushaf dikirim ke setiap wilayah, kemudian beliau memerintahkan untuk membakar mushaf lainnya.',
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
    id: 'nadia_q_13',
    topic: 'Pengumpulan & Tujuh Huruf',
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
    questions: questions.length > 0 ? questions : fallback.questions,
    updatedAtMs:
      typeof obj.updatedAtMs === 'number' && Number.isFinite(obj.updatedAtMs)
        ? obj.updatedAtMs
        : Date.now(),
  };
}
