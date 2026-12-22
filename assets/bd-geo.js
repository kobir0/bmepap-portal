/* Bangladesh 8 Divisions & 64 Districts (Bangla primary + English search aliases) */
(function () {
  const BD_GEO = [
    {
      division: 'ঢাকা',
      aliases: 'dhaka',
      districts: [
        { name: 'ঢাকা', en: 'dhaka' },
        { name: 'গাজীপুর', en: 'gazipur' },
        { name: 'কিশোরগঞ্জ', en: 'kishoreganj' },
        { name: 'মানিকগঞ্জ', en: 'manikganj' },
        { name: 'মুন্সীগঞ্জ', en: 'munshiganj' },
        { name: 'নারায়ণগঞ্জ', en: 'narayanganj' },
        { name: 'নরসিংদী', en: 'narsingdi' },
        { name: 'টাঙ্গাইল', en: 'tangail' },
        { name: 'ফরিদপুর', en: 'faridpur' },
        { name: 'গোপালগঞ্জ', en: 'gopalganj' },
        { name: 'মাদারীপুর', en: 'madaripur' },
        { name: 'রাজবাড়ী', en: 'rajbari' },
        { name: 'শরীয়তপুর', en: 'shariatpur' }
      ]
    },
    {
      division: 'চট্টগ্রাম',
      aliases: 'chattogram chittagong ctg',
      districts: [
        { name: 'চট্টগ্রাম', en: 'chattogram chittagong ctg' },
        { name: 'কক্সবাজার', en: "cox's bazar coxs bazar coxbazar" },
        { name: 'বান্দরবান', en: 'bandarban' },
        { name: 'ব্রাহ্মণবাড়িয়া', en: 'brahmanbaria bbaria' },
        { name: 'চাঁদপুর', en: 'chandpur' },
        { name: 'কুমিল্লা', en: 'cumilla comilla' },
        { name: 'ফেনী', en: 'feni' },
        { name: 'খাগড়াছড়ি', en: 'khagrachhari khagrachari' },
        { name: 'লক্ষ্মীপুর', en: 'lakshmipur laxmipur' },
        { name: 'নোয়াখালী', en: 'noakhali' },
        { name: 'রাঙ্গামাটি', en: 'rangamati' }
      ]
    },
    {
      division: 'রাজশাহী',
      aliases: 'rajshahi',
      districts: [
        { name: 'রাজশাহী', en: 'rajshahi' },
        { name: 'বগুড়া', en: 'bogura bogra' },
        { name: 'জয়পুরহাট', en: 'joypurhat' },
        { name: 'নওগাঁ', en: 'naogaon' },
        { name: 'নাটোর', en: 'natore' },
        { name: 'চাঁপাইনবাবগঞ্জ', en: 'chapainawabganj nawabganj chapai' },
        { name: 'পাবনা', en: 'pabna' },
        { name: 'সিরাজগঞ্জ', en: 'sirajganj' }
      ]
    },
    {
      division: 'খুলনা',
      aliases: 'khulna',
      districts: [
        { name: 'খুলনা', en: 'khulna' },
        { name: 'বাগেরহাট', en: 'bagerhat' },
        { name: 'চুয়াডাঙ্গা', en: 'chuadanga' },
        { name: 'যশোর', en: 'jashore jessore' },
        { name: 'ঝিনাইদহ', en: 'jhenaidah jhenaida' },
        { name: 'কুষ্টিয়া', en: 'kushtia' },
        { name: 'মাগুরা', en: 'magura' },
        { name: 'মেহেরপুর', en: 'meherpur' },
        { name: 'নড়াইল', en: 'narail' },
        { name: 'সাতক্ষীরা', en: 'satkhira' }
      ]
    },
    {
      division: 'বরিশাল',
      aliases: 'barishal barisal',
      districts: [
        { name: 'বরিশাল', en: 'barishal barisal' },
        { name: 'বরগুনা', en: 'barguna' },
        { name: 'ভোলা', en: 'bhola' },
        { name: 'ঝালকাঠি', en: 'jhalokati jhalokathi jhalakathi' },
        { name: 'পটুয়াখালী', en: 'patuakhali' },
        { name: 'পিরোজপুর', en: 'pirojpur' }
      ]
    },
    {
      division: 'সিলেট',
      aliases: 'sylhet',
      districts: [
        { name: 'সিলেট', en: 'sylhet' },
        { name: 'হবিগঞ্জ', en: 'habiganj' },
        { name: 'মৌলভীবাজার', en: 'moulvibazar' },
        { name: 'সুনামগঞ্জ', en: 'sunamganj' }
      ]
    },
    {
      division: 'রংপুর',
      aliases: 'rangpur',
      districts: [
        { name: 'রংপুর', en: 'rangpur' },
        { name: 'দিনাজপুর', en: 'dinajpur' },
        { name: 'গাইবান্ধা', en: 'gaibandha' },
        { name: 'কুড়িগ্রাম', en: 'kurigram' },
        { name: 'লালমনিরহাট', en: 'lalmonirhat' },
        { name: 'নীলফামারী', en: 'nilphamari' },
        { name: 'পঞ্চগড়', en: 'panchagarh' },
        { name: 'ঠাকুরগাঁও', en: 'thakurgaon' }
      ]
    },
    {
      division: 'ময়মনসিংহ',
      aliases: 'mymensingh',
      districts: [
        { name: 'ময়মনসিংহ', en: 'mymensingh' },
        { name: 'জামালপুর', en: 'jamalpur' },
        { name: 'নেত্রকোনা', en: 'netrokona netrakona' },
        { name: 'শেরপুর', en: 'sherpur' }
      ]
    }
  ];

  const DIVISIONS = BD_GEO.map(d => d.division);
  const DISTRICTS_BY_DIV = {};
  const ALL_DISTRICTS = [];
  const DIV_OF_DISTRICT = {};

  BD_GEO.forEach(g => {
    DISTRICTS_BY_DIV[g.division] = g.districts;
    g.districts.forEach(dt => {
      ALL_DISTRICTS.push({ name: dt.name, en: dt.en, division: g.division });
      DIV_OF_DISTRICT[dt.name] = g.division;
    });
  });

  function normGeo(s) {
    return String(s || '').normalize('NFC')
      .replace(/\u09df/g, '\u09af\u09bc')
      .replace(/\u09dc/g, '\u09a1\u09bc')
      .replace(/\u09dd/g, '\u09a2\u09bc')
      .toLowerCase().trim();
  }

  function findDistricts(division, query) {
    const base = division && DISTRICTS_BY_DIV[division]
      ? DISTRICTS_BY_DIV[division].map(d => ({ name: d.name, en: d.en, division }))
      : ALL_DISTRICTS;
    const q = normGeo(query);
    if (!q) return base;
    return base.filter(d => normGeo(d.name).includes(q) || d.en.includes(q) || normGeo(d.division).includes(q));
  }

  function divisionOf(district) {
    if (!district) return '';
    const n = normGeo(district);
    const hit = ALL_DISTRICTS.find(d => normGeo(d.name) === n);
    return hit ? hit.division : '';
  }

  window.BDGeo = {
    DATA: BD_GEO,
    DIVISIONS,
    DISTRICTS_BY_DIV,
    ALL_DISTRICTS,
    findDistricts,
    divisionOf,
    normGeo
  };
})();
