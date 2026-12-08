/* =========================================================
   Ganti teks, angka & link di sini
   ========================================================= */
window.HEXA = {
  email: 'halo@hexaintegra.com',
  bookUrl: 'https://wa.me/6282143558433',
  linkedin: 'https://www.linkedin.com/company/hexaintegramandiri',
  services: ['CUSTOM SOFTWARE','SAAS','AI INTEGRATION','WEB DEV','MOBILE APPS','CRM','ERP','AUTOMATION','CLOUD & DEVOPS','DESKTOP APPS','E-COMMERCE','TESTING & QA'],

  /* w = panjang zona di dunia 3D, sky = [atas, bawah], night = 0..1 */
  zones: [
    {id:'intro', tag:'Intro', name:'INTRO', w:28, sky:['#3a8de0','#bfe6ff'], night:0, ground:'#4cab52', file:'hexabot.tsx', lv:'PLAYER 1 · READY', title:'Halo, aku HEXABOT.',
     body:`<p>Maskot Hexa Integra Mandiri. Ikuti aku menelusuri perjalanan HEXA, dari 2018 sampai hari ini.</p>
     <div class="stats"><div class="stat"><b>2018</b><span>tahun berdiri</span></div><div class="stat"><b>7+</b><span>tahun berkarya</span></div><div class="stat"><b>5</b><span>produk dibangun</span></div></div>`},
    {id:'boot', tag:'2018', name:'2018 · BERDIRI', w:28, sky:['#ff8f6a','#ffd0a0'], night:0, ground:'#a8774a', file:'2018-berdiri.ts', lv:'LEVEL 01 · 2018', title:'HEXA lahir.',
     body:`<p>Hexa Integra Mandiri didirikan pada akhir tahun 2018. Satu ide, satu ruang kerja, dan tekad untuk membangun software yang berguna.</p>`},
    {id:'school', tag:'2019', name:'2019 · FONDASI', w:28, sky:['#5fc0ff','#d8f2ff'], night:0, ground:'#4cab52', file:'2019-fondasi.ts', lv:'LEVEL 02 · 2019', title:'Fondasi dibangun.',
     body:`<p>Pondasi perusahaan disusun satu per satu, dan bisnis mulai berjalan.</p>`},
    {id:'gameover', tag:'2020', name:'2020 · PANDEMI', w:28, sky:['#12050a','#451019'], night:1, ground:'#45404f', file:'2020-pandemi.ts', lv:'LEVEL 03 · 2020', title:'Tetap berkarya.',
     body:`<p>Badai pandemi COVID-19 menghentikan banyak hal. HEXA memilih tekan CONTINUE dan terus berkarya.</p>`},
    {id:'octa', tag:'2021', name:'2021 · OCTA VMS', w:30, sky:['#17498a','#7cc4ee'], night:.15, ground:'#b5804a', file:'2021-octa-vms.ts', lv:'LEVEL 04 · 2021', title:'Produk pertama: OCTA VMS.',
     body:`<p>Sistem monitoring kapal. Posisi, rute, dan status armada terpantau dari satu layar.</p>`},
    {id:'boscod', tag:'2022', name:'2022 · bosCOD', w:30, sky:['#ff9a62','#ffe2ad'], night:0, ground:'#45454f', file:'2022-boscod.ts', lv:'LEVEL 05 · 2022', title:'Kolaborasi: bosCOD.',
     body:`<p>Bersama perusahaan swasta di Surabaya, HEXA membangun bosCOD, platform kurir untuk pengiriman COD.</p>`},
    {id:'studio', tag:'2023', name:'2023 · INOVASI', w:28, sky:['#101036','#55308a'], night:1, ground:'#6a5a96', file:'2023-inovasi.ts', lv:'LEVEL 06 · 2023', title:'Dua produk berjalan, HEXA terus berinovasi.',
     body:`<p>OCTA VMS dan bosCOD berjalan dengan baik. Kubus HEXA terus menyusun ide-ide baru.</p>`},
    {id:'grind', tag:'2024', name:'2024 · MELAYANI', w:30, sky:['#4a2a6a','#ff9a6a'], night:.4, ground:'#55556a', file:'2024-melayani.ts', lv:'LEVEL 07 · 2024', title:'Pelanggan baru, pelanggan lama.',
     body:`<p>Monster raksasa boleh mengamuk di kota, pintu HEXA tetap terbuka. HEXA terus melayani pelanggan baru dan lama. Coba klik AC-nya, servis sendiri.</p><button class="btn" id="acfix">PERBAIKI AC</button>`},
    {id:'products', tag:'2025', name:'2025 · PRODUK BARU', w:30, sky:['#171148','#6a45b0'], night:1, ground:'#6a5a96', file:'2025-produk-baru.ts', lv:'LEVEL 08 · 2025', title:'Tiga produk baru.',
     body:`<p>KelolaAC, RT Monitor, dan Jam Kerja, versi awal. Dibangun untuk kebutuhan custom klien, dan baru saja dimulai.</p>`},
    {id:'street', tag:'Layanan', name:'SERVICE STREET', w:56, sky:['#0b0b26','#34196a'], night:1, ground:'#3f3f55', file:'services.json', lv:'PART 2 · SERVICE STREET', title:'Toko-toko menyala saat kita lewat.',
     body:`<p>Dua belas layanan, satu jalan. Jalan terus.</p>`},
    {id:'arsenal', tag:'Stack', name:'THE ARSENAL', w:30, sky:['#050f1c','#10424f'], night:1, ground:'#2b3858', file:'stack.config.js', lv:'PART 3 · THE ARSENAL', title:'Senjata yang dipakai tiap hari.',
     body:`<span class="grp">FRONTEND</span><div class="chips"><i class="chip">React</i><i class="chip">Next.js</i><i class="chip">Vue</i><i class="chip">Tailwind</i><i class="chip">TypeScript</i></div>
     <span class="grp">BACKEND</span><div class="chips"><i class="chip">Node</i><i class="chip">Laravel</i><i class="chip">Python</i><i class="chip">Go</i></div>
     <span class="grp">DATA · CLOUD · AI</span><div class="chips"><i class="chip">Postgres</i><i class="chip">Redis</i><i class="chip">AWS</i><i class="chip">Docker</i><i class="chip">OpenAI</i><i class="chip">n8n</i></div>`},
    {id:'map', tag:'Kontak', name:'KONTAK HEXA', w:32, sky:['#3a8de0','#c8ecff'], night:0, ground:'#c9ccd3', file:'kontak.md', lv:'KONTAK · MAMPIR KE WORKSHOP', title:'Hexa Integra Mandiri IT Workshop',
     body:`<p>Datang dengan janji temu supaya tim siap menyambut Anda.</p>
     <ul class="ci">
      <li><svg viewBox="0 0 24 24"><path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z"/><circle cx="12" cy="10" r="2.6"/></svg><span>Jl. Bukit Kismadani, Bluru Kidul, Sidoarjo, Jawa Timur</span></li>
      <li><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg><span>Senin–Jumat, 08.00–17.00 WIB</span></li>
      <li><svg viewBox="0 0 24 24"><path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 6 6L16 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z"/></svg><a href="tel:+6282143558433">0821 4355 8433</a></li></ul>
     <a class="btn gold" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&destination=Hexa+Integra+Mandiri+IT+Workshop%2C+Jl.+Bukit+Kismadani%2C+Bluru+Kidul%2C+Sidoarjo">PETUNJUK ARAH</a><a class="btn alt" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=Hexa+Integra+Mandiri+IT+Workshop%2C+Jl.+Bukit+Kismadani%2C+Bluru+Kidul%2C+Sidoarjo">GOOGLE MAPS →</a>`},
    {id:'p2', tag:'Player 2', name:'PLAYER 2', w:32, sky:['#07071c','#232366'], night:1, ground:'#6a5a96', file:'player2.sh', lv:'PLAYER 2 · PRESS START', title:'Butuh Player 2. Itu kamu.',
     body:`<p>Punya ide sistem atau aplikasi? Ajak Hexa Integra Mandiri. Pilih quest-mu:</p>
     <a class="btn" data-q="Bangun produk">▶ BANGUN PRODUK</a><a class="btn" data-q="Sistem monitoring">▶ SISTEM MONITORING</a><a class="btn" data-q="Aplikasi custom">▶ APLIKASI CUSTOM</a><br>
     <a class="btn gold" id="book" target="_blank" rel="noopener">CHAT WHATSAPP</a><a class="btn alt" id="mail">EMAIL</a><a class="btn alt" id="li" target="_blank" rel="noopener">LINKEDIN</a>
     <p style="margin-top:10px">atau tulis ke <b id="mailtxt" style="color:var(--gold)"></b></p>`},
  ],
};
