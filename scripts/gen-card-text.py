import json, sys
KEYS = ["welcomeTitle","welcomeIntro","welcomeNow","stepLang","stepType","stepChat","howItWorks","welcomeAlt",
"limitLabel","limitTitle","limitBody","limitPro","seePro","limitAlt",
"helpLabel","helpTitle","helpIntro","helpLang","helpType","helpTone","helpOnOff","helpFeedback","helpCodes","helpAlt"]
T = {}
T["en"] = ["Hi, I'm Foxi","I translate this group's chat, so everyone can write in their own language.","Translating now","Pick this group's languages","Tell Foxi what kind of group this is","Chat as usual. Foxi replies with the translation.","How it works","Foxi: hi! Pick this group's languages",
"FREE PLAN · TODAY","{n} of {n} used","Today's {n} free translations are used. Foxi starts again at midnight (Thailand time).","Pro: more translations and up to 5 languages.","See Pro","Foxi: {n}/{n} translations used today",
"HELP","What Foxi can do","Foxi translates every message into the group's languages.","Pick languages","Set the group type: hotel, factory, logistics…","Change the tone: formal, clear, casual, auto","Pause Foxi or turn it back on","Send a note to the Foxi team","Language codes","Foxi: commands"]
T["th"] = ["สวัสดี ฉันคือ Foxi","Foxi แปลแชทในกลุ่มนี้ ให้ทุกคนพิมพ์ภาษาของตัวเองได้","ตอนนี้แปลเป็น","เลือกภาษาของกลุ่มนี้","บอก Foxi ว่ากลุ่มนี้เป็นกลุ่มแบบไหน","คุยกันตามปกติ Foxi จะตอบด้วยคำแปล","วิธีใช้","Foxi: สวัสดี! เลือกภาษาของกลุ่มนี้",
"แพ็กเกจฟรี · วันนี้","ใช้ไป {n} จาก {n}","วันนี้แปลครบ {n} ข้อความฟรีแล้ว Foxi จะแปลต่อตอนเที่ยงคืน (เวลาไทย)","Pro: แปลได้มากขึ้น และใช้ได้สูงสุด 5 ภาษา","ดู Pro","Foxi: วันนี้ใช้ครบ {n}/{n} ข้อความแล้ว",
"วิธีใช้","Foxi ทำอะไรได้บ้าง","Foxi แปลทุกข้อความเป็นภาษาของกลุ่ม","เลือกภาษา","ตั้งประเภทกลุ่ม: hotel, factory, logistics…","เปลี่ยนโทน: formal, clear, casual, auto","หยุด Foxi ชั่วคราว หรือเปิดอีกครั้ง","ส่งข้อความถึงทีม Foxi","รหัสภาษา","Foxi: คำสั่ง"]
T["my"] = ["မင်္ဂလာပါ၊ Foxi ပါ","ဒီ Group ထဲက Chat ကို Foxi ဘာသာပြန်ပေးမယ်။ လူတိုင်း ကိုယ့်ဘာသာစကားနဲ့ ရေးလို့ရပါတယ်။","အခု ဘာသာပြန်နေတာ","ဒီ Group ရဲ့ ဘာသာစကားတွေ ရွေးပါ","ဒီ Group က ဘယ်လို Group လဲ Foxi ကို ပြောပြပါ","ပုံမှန်အတိုင်း Chat လုပ်ပါ။ Foxi က ဘာသာပြန်ပြီး ပြန်ဖြေပေးမယ်။","သုံးနည်း","Foxi: မင်္ဂလာပါ! Group ရဲ့ ဘာသာစကား ရွေးပါ",
"အခမဲ့ Plan · ဒီနေ့","{n} ထဲက {n} သုံးပြီး","ဒီနေ့ အခမဲ့ ဘာသာပြန် {n} ခု ပြည့်သွားပြီ။ ည ၁၂ နာရီ (ထိုင်းစံတော်ချိန်) မှာ Foxi ပြန်စမယ်။","Pro: ဘာသာပြန် ပိုများပြီး ဘာသာစကား ၅ မျိုးအထိ။","Pro ကြည့်မယ်","Foxi: ဒီနေ့ ဘာသာပြန် {n}/{n} သုံးပြီးပြီ",
"အကူအညီ","Foxi ဘာတွေလုပ်ပေးလဲ","Message တိုင်းကို Group ရဲ့ ဘာသာစကားတွေနဲ့ Foxi ဘာသာပြန်ပေးတယ်။","ဘာသာစကား ရွေးမယ်","Group အမျိုးအစား သတ်မှတ်မယ်: hotel, factory, logistics…","လေသံ ပြောင်းမယ်: formal, clear, casual, auto","Foxi ကို ခဏရပ်မယ် ဒါမှမဟုတ် ပြန်ဖွင့်မယ်","Foxi အဖွဲ့ဆီ စာပို့မယ်","ဘာသာစကား ကုဒ်","Foxi: Command များ"]
T["zh"] = ["你好，我是 Foxi","我会翻译这个群的聊天，大家都可以用自己的语言发消息。","当前翻译","选择这个群的语言","告诉 Foxi 这是什么类型的群","照常聊天，Foxi 会回复翻译。","使用方法","Foxi：你好！请选择这个群的语言",
"免费版 · 今天","已用 {n}/{n}","今天的 {n} 条免费翻译已用完。Foxi 将在午夜（泰国时间）重新开始。","Pro：更多翻译，最多 5 种语言。","查看 Pro","Foxi：今天已用 {n}/{n} 条翻译",
"帮助","Foxi 能做什么","Foxi 会把每条消息翻译成群里设置的语言。","选择语言","设置群类型：hotel、factory、logistics…","更改语气：formal、clear、casual、auto","暂停 Foxi 或重新开启","给 Foxi 团队留言","语言代码","Foxi：指令"]
T["zh-tw"] = ["你好，我是 Foxi","我會翻譯這個群組的聊天，大家都可以用自己的語言發訊息。","目前翻譯","選擇這個群組的語言","告訴 Foxi 這是什麼類型的群組","照常聊天，Foxi 會回覆翻譯。","使用方法","Foxi：你好！請選擇這個群組的語言",
"免費方案 · 今天","已用 {n}/{n}","今天的 {n} 則免費翻譯已用完。Foxi 將在午夜（泰國時間）重新開始。","Pro：更多翻譯，最多 5 種語言。","查看 Pro","Foxi：今天已用 {n}/{n} 則翻譯",
"說明","Foxi 能做什麼","Foxi 會把每則訊息翻譯成群組設定的語言。","選擇語言","設定群組類型：hotel、factory、logistics…","變更語氣：formal、clear、casual、auto","暫停 Foxi 或重新開啟","給 Foxi 團隊留言","語言代碼","Foxi：指令"]
T["lo"] = ["ສະບາຍດີ, ຂ້ອຍແມ່ນ Foxi","ຂ້ອຍແປແຊັດໃນກຸ່ມນີ້ ເພື່ອໃຫ້ທຸກຄົນຂຽນເປັນພາສາຂອງຕົນເອງໄດ້.","ກຳລັງແປເປັນ","ເລືອກພາສາຂອງກຸ່ມນີ້","ບອກ Foxi ວ່າກຸ່ມນີ້ເປັນກຸ່ມແບບໃດ","ລົມກັນຕາມປົກກະຕິ. Foxi ຈະຕອບດ້ວຍຄຳແປ.","ວິທີໃຊ້","Foxi: ສະບາຍດີ! ເລືອກພາສາຂອງກຸ່ມນີ້",
"ແພັກເກດຟຣີ · ມື້ນີ້","ໃຊ້ແລ້ວ {n} ຈາກ {n}","ມື້ນີ້ໃຊ້ຄຳແປຟຣີຄົບ {n} ຂໍ້ຄວາມແລ້ວ. Foxi ຈະເລີ່ມແປໃໝ່ຕອນທ່ຽງຄືນ (ເວລາໄທ).","Pro: ແປໄດ້ຫຼາຍຂຶ້ນ ແລະ ໃຊ້ໄດ້ເຖິງ 5 ພາສາ.","ເບິ່ງ Pro","Foxi: ມື້ນີ້ໃຊ້ຄຳແປຄົບ {n}/{n} ແລ້ວ",
"ຊ່ວຍເຫຼືອ","Foxi ເຮັດຫຍັງໄດ້ແດ່","Foxi ແປທຸກຂໍ້ຄວາມເປັນພາສາຂອງກຸ່ມ.","ເລືອກພາສາ","ຕັ້ງປະເພດກຸ່ມ: hotel, factory, logistics…","ປ່ຽນໂທນ: formal, clear, casual, auto","ຢຸດ Foxi ຊົ່ວຄາວ ຫຼື ເປີດຄືນ","ສົ່ງຂໍ້ຄວາມຫາທີມ Foxi","ລະຫັດພາສາ","Foxi: ຄຳສັ່ງ"]
T["km"] = ["សួស្តី ខ្ញុំគឺ Foxi","ខ្ញុំបកប្រែការជជែកក្នុងក្រុមនេះ ដើម្បីឱ្យគ្រប់គ្នាអាចសរសេរជាភាសារបស់ខ្លួន។","កំពុងបកប្រែជា","ជ្រើសរើសភាសារបស់ក្រុមនេះ","ប្រាប់ Foxi ថាក្រុមនេះជាក្រុមប្រភេទអ្វី","ជជែកដូចធម្មតា។ Foxi នឹងឆ្លើយតបជាការបកប្រែ។","របៀបប្រើ","Foxi: សួស្តី! ជ្រើសរើសភាសារបស់ក្រុមនេះ",
"គម្រោងឥតគិតថ្លៃ · ថ្ងៃនេះ","បានប្រើ {n} ក្នុងចំណោម {n}","ការបកប្រែឥតគិតថ្លៃ {n} សម្រាប់ថ្ងៃនេះត្រូវបានប្រើអស់ហើយ។ Foxi នឹងចាប់ផ្តើមម្តងទៀតនៅពាក់កណ្តាលអធ្រាត្រ (ម៉ោងថៃ)។","Pro: បកប្រែបានច្រើនជាងមុន និងរហូតដល់ 5 ភាសា។","មើល Pro","Foxi: ថ្ងៃនេះបានប្រើការបកប្រែ {n}/{n} ហើយ",
"ជំនួយ","Foxi អាចធ្វើអ្វីបាន","Foxi បកប្រែសារនីមួយៗទៅជាភាសារបស់ក្រុម។","ជ្រើសរើសភាសា","កំណត់ប្រភេទក្រុម: hotel, factory, logistics…","ប្តូរសម្លេង: formal, clear, casual, auto","ផ្អាក Foxi ឬបើកវាឡើងវិញ","ផ្ញើសារទៅក្រុម Foxi","កូដភាសា","Foxi: ពាក្យបញ្ជា"]
T["ja"] = ["こんにちは、Foxi です","このグループのチャットを翻訳します。みんな自分の言語で書けます。","現在の翻訳言語","このグループの言語を選ぶ","どんなグループか Foxi に教える","いつも通りチャットするだけ。Foxi が翻訳で返信します。","使い方","Foxi：こんにちは！このグループの言語を選んでください",
"無料プラン · 今日","{n} / {n} 使用済み","今日の無料翻訳 {n} 件を使い切りました。Foxi は深夜0時（タイ時間）に再開します。","Pro：翻訳数が増え、最大5言語まで。","Pro を見る","Foxi：今日の翻訳 {n}/{n} 件を使い切りました",
"ヘルプ","Foxi でできること","Foxi はすべてのメッセージをグループの言語に翻訳します。","言語を選ぶ","グループの種類を設定：hotel、factory、logistics…","トーンを変える：formal、clear、casual、auto","Foxi を一時停止・再開","Foxi チームにメッセージを送る","言語コード","Foxi：コマンド"]
T["ko"] = ["안녕하세요, Foxi예요","이 그룹의 채팅을 번역해요. 모두 자기 언어로 쓸 수 있어요.","지금 번역 중인 언어","이 그룹의 언어 고르기","어떤 그룹인지 Foxi에게 알려 주기","평소처럼 채팅하세요. Foxi가 번역으로 답해요.","사용 방법","Foxi: 안녕하세요! 이 그룹의 언어를 골라 주세요",
"무료 플랜 · 오늘","{n}개 중 {n}개 사용","오늘의 무료 번역 {n}개를 다 썼어요. Foxi는 자정(태국 시간)에 다시 시작해요.","Pro: 더 많은 번역, 최대 5개 언어.","Pro 보기","Foxi: 오늘 번역 {n}/{n}개를 다 썼어요",
"도움말","Foxi가 할 수 있는 일","Foxi는 모든 메시지를 그룹의 언어로 번역해요.","언어 고르기","그룹 종류 설정: hotel, factory, logistics…","말투 바꾸기: formal, clear, casual, auto","Foxi 일시 중지 또는 다시 켜기","Foxi 팀에 메모 보내기","언어 코드","Foxi: 명령어"]
T["vi"] = ["Xin chào, mình là Foxi","Mình dịch tin nhắn trong nhóm này, để mọi người viết bằng ngôn ngữ của mình.","Đang dịch sang","Chọn ngôn ngữ cho nhóm","Cho Foxi biết đây là nhóm gì","Cứ trò chuyện như bình thường. Foxi sẽ trả lời bằng bản dịch.","Cách dùng","Foxi: xin chào! Hãy chọn ngôn ngữ cho nhóm",
"GÓI MIỄN PHÍ · HÔM NAY","Đã dùng {n}/{n}","Đã dùng hết {n} lượt dịch miễn phí hôm nay. Foxi sẽ dịch lại từ nửa đêm (giờ Thái Lan).","Pro: nhiều lượt dịch hơn và tối đa 5 ngôn ngữ.","Xem Pro","Foxi: hôm nay đã dùng {n}/{n} lượt dịch",
"TRỢ GIÚP","Foxi làm được gì","Foxi dịch mọi tin nhắn sang các ngôn ngữ của nhóm.","Chọn ngôn ngữ","Đặt loại nhóm: hotel, factory, logistics…","Đổi giọng văn: formal, clear, casual, auto","Tạm dừng hoặc bật lại Foxi","Gửi góp ý cho đội Foxi","Mã ngôn ngữ","Foxi: các lệnh"]
T["id"] = ["Halo, aku Foxi","Aku menerjemahkan obrolan grup ini, jadi semua orang bisa menulis dalam bahasanya sendiri.","Sekarang menerjemahkan","Pilih bahasa grup ini","Beri tahu Foxi jenis grup ini","Ngobrol seperti biasa. Foxi membalas dengan terjemahannya.","Cara kerja","Foxi: halo! Pilih bahasa grup ini",
"PAKET GRATIS · HARI INI","{n} dari {n} terpakai","{n} terjemahan gratis hari ini sudah habis. Foxi mulai lagi tengah malam (waktu Thailand).","Pro: lebih banyak terjemahan dan hingga 5 bahasa.","Lihat Pro","Foxi: {n}/{n} terjemahan hari ini terpakai",
"BANTUAN","Yang bisa dilakukan Foxi","Foxi menerjemahkan setiap pesan ke bahasa grup.","Pilih bahasa","Atur jenis grup: hotel, factory, logistics…","Ubah nada: formal, clear, casual, auto","Jeda Foxi atau nyalakan lagi","Kirim catatan ke tim Foxi","Kode bahasa","Foxi: perintah"]
T["ms"] = ["Hai, saya Foxi","Saya menterjemah sembang kumpulan ini, supaya semua orang boleh menulis dalam bahasa sendiri.","Sedang menterjemah ke","Pilih bahasa kumpulan ini","Beritahu Foxi jenis kumpulan ini","Bersembang seperti biasa. Foxi membalas dengan terjemahan.","Cara guna","Foxi: hai! Pilih bahasa kumpulan ini",
"PELAN PERCUMA · HARI INI","{n} daripada {n} digunakan","{n} terjemahan percuma hari ini sudah habis. Foxi mula semula pada tengah malam (waktu Thailand).","Pro: lebih banyak terjemahan dan sehingga 5 bahasa.","Lihat Pro","Foxi: {n}/{n} terjemahan hari ini digunakan",
"BANTUAN","Apa yang Foxi boleh buat","Foxi menterjemah setiap mesej ke bahasa kumpulan.","Pilih bahasa","Tetapkan jenis kumpulan: hotel, factory, logistics…","Tukar nada: formal, clear, casual, auto","Jeda Foxi atau hidupkan semula","Hantar nota kepada pasukan Foxi","Kod bahasa","Foxi: arahan"]
T["tl"] = ["Hi, ako si Foxi","Isinasalin ko ang chat ng grupong ito, para makapagsulat ang lahat sa sarili nilang wika.","Isinasalin ngayon sa","Piliin ang mga wika ng grupo","Sabihin kay Foxi kung anong klaseng grupo ito","Mag-chat lang gaya ng dati. Sasagot si Foxi ng salin.","Paano gamitin","Foxi: hi! Piliin ang mga wika ng grupo",
"LIBRENG PLAN · NGAYONG ARAW","{n} sa {n} nagamit na","Naubos na ang {n} libreng salin ngayong araw. Magsisimula ulit si Foxi sa hatinggabi (oras sa Thailand).","Pro: mas maraming salin at hanggang 5 wika.","Tingnan ang Pro","Foxi: nagamit na ang {n}/{n} salin ngayong araw",
"TULONG","Ano ang kaya ni Foxi","Isinasalin ni Foxi ang bawat mensahe sa mga wika ng grupo.","Pumili ng wika","Itakda ang uri ng grupo: hotel, factory, logistics…","Palitan ang tono: formal, clear, casual, auto","I-pause si Foxi o buksan ulit","Magpadala ng mensahe sa Foxi team","Mga code ng wika","Foxi: mga command"]
T["hi"] = ["नमस्ते, मैं Foxi हूँ","मैं इस ग्रुप की चैट का अनुवाद करता हूँ, ताकि हर कोई अपनी भाषा में लिख सके।","अभी अनुवाद हो रहा है","इस ग्रुप की भाषाएँ चुनें","Foxi को बताएँ कि यह किस तरह का ग्रुप है","हमेशा की तरह चैट करें। Foxi अनुवाद के साथ जवाब देगा।","कैसे काम करता है","Foxi: नमस्ते! इस ग्रुप की भाषाएँ चुनें",
"फ़्री प्लान · आज","{n} में से {n} इस्तेमाल","आज के {n} मुफ़्त अनुवाद पूरे हो गए। Foxi आधी रात (थाईलैंड समय) से फिर शुरू करेगा।","Pro: ज़्यादा अनुवाद और 5 भाषाओं तक।","Pro देखें","Foxi: आज {n}/{n} अनुवाद इस्तेमाल हो गए",
"मदद","Foxi क्या कर सकता है","Foxi हर मैसेज का ग्रुप की भाषाओं में अनुवाद करता है।","भाषाएँ चुनें","ग्रुप का प्रकार सेट करें: hotel, factory, logistics…","टोन बदलें: formal, clear, casual, auto","Foxi को रोकें या फिर से चालू करें","Foxi टीम को संदेश भेजें","भाषा कोड","Foxi: कमांड"]
T["ru"] = ["Привет, я Foxi","Я перевожу чат этой группы, чтобы каждый мог писать на своём языке.","Сейчас перевожу на","Выберите языки группы","Расскажите Foxi, что это за группа","Общайтесь как обычно. Foxi ответит переводом.","Как это работает","Foxi: привет! Выберите языки группы",
"БЕСПЛАТНЫЙ ТАРИФ · СЕГОДНЯ","Использовано {n} из {n}","{n} бесплатных переводов на сегодня закончились. Foxi снова начнёт в полночь (по времени Таиланда).","Pro: больше переводов и до 5 языков.","Смотреть Pro","Foxi: сегодня использовано {n}/{n} переводов",
"ПОМОЩЬ","Что умеет Foxi","Foxi переводит каждое сообщение на языки группы.","Выбрать языки","Указать тип группы: hotel, factory, logistics…","Сменить тон: formal, clear, casual, auto","Приостановить Foxi или включить снова","Написать команде Foxi","Коды языков","Foxi: команды"]
T["fr"] = ["Bonjour, je suis Foxi","Je traduis le chat de ce groupe, pour que chacun écrive dans sa langue.","Traduction actuelle","Choisissez les langues du groupe","Dites à Foxi quel type de groupe c'est","Discutez comme d'habitude. Foxi répond avec la traduction.","Comment ça marche","Foxi : bonjour ! Choisissez les langues du groupe",
"FORMULE GRATUITE · AUJOURD'HUI","{n} sur {n} utilisées","Les {n} traductions gratuites du jour sont épuisées. Foxi reprend à minuit (heure de Thaïlande).","Pro : plus de traductions et jusqu'à 5 langues.","Voir Pro","Foxi : {n}/{n} traductions utilisées aujourd'hui",
"AIDE","Ce que Foxi sait faire","Foxi traduit chaque message dans les langues du groupe.","Choisir les langues","Définir le type de groupe : hotel, factory, logistics…","Changer le ton : formal, clear, casual, auto","Mettre Foxi en pause ou le relancer","Envoyer un mot à l'équipe Foxi","Codes de langue","Foxi : commandes"]
T["de"] = ["Hallo, ich bin Foxi","Ich übersetze den Chat dieser Gruppe, damit alle in ihrer eigenen Sprache schreiben können.","Übersetzt gerade in","Sprachen der Gruppe wählen","Foxi sagen, was für eine Gruppe das ist","Einfach wie immer chatten. Foxi antwortet mit der Übersetzung.","So funktioniert's","Foxi: Hallo! Wählt die Sprachen der Gruppe",
"GRATIS-TARIF · HEUTE","{n} von {n} genutzt","Die {n} kostenlosen Übersetzungen für heute sind aufgebraucht. Foxi macht um Mitternacht (Thailand-Zeit) weiter.","Pro: mehr Übersetzungen und bis zu 5 Sprachen.","Pro ansehen","Foxi: heute {n}/{n} Übersetzungen genutzt",
"HILFE","Was Foxi kann","Foxi übersetzt jede Nachricht in die Sprachen der Gruppe.","Sprachen wählen","Gruppentyp festlegen: hotel, factory, logistics…","Ton ändern: formal, clear, casual, auto","Foxi pausieren oder wieder einschalten","Dem Foxi-Team eine Nachricht senden","Sprachcodes","Foxi: Befehle"]
T["es"] = ["Hola, soy Foxi","Traduzco el chat de este grupo para que cada uno escriba en su idioma.","Traduciendo ahora a","Elige los idiomas del grupo","Dile a Foxi qué tipo de grupo es","Chatea como siempre. Foxi responde con la traducción.","Cómo funciona","Foxi: ¡hola! Elige los idiomas del grupo",
"PLAN GRATIS · HOY","{n} de {n} usadas","Se usaron las {n} traducciones gratis de hoy. Foxi vuelve a empezar a medianoche (hora de Tailandia).","Pro: más traducciones y hasta 5 idiomas.","Ver Pro","Foxi: hoy se usaron {n}/{n} traducciones",
"AYUDA","Lo que Foxi puede hacer","Foxi traduce cada mensaje a los idiomas del grupo.","Elegir idiomas","Definir el tipo de grupo: hotel, factory, logistics…","Cambiar el tono: formal, clear, casual, auto","Pausar Foxi o volver a activarlo","Enviar una nota al equipo de Foxi","Códigos de idioma","Foxi: comandos"]
T["it"] = ["Ciao, sono Foxi","Traduco la chat di questo gruppo, così ognuno può scrivere nella propria lingua.","Traduco ora in","Scegli le lingue del gruppo","Di' a Foxi che tipo di gruppo è","Chatta come sempre. Foxi risponde con la traduzione.","Come funziona","Foxi: ciao! Scegli le lingue del gruppo",
"PIANO GRATUITO · OGGI","{n} su {n} usate","Le {n} traduzioni gratuite di oggi sono finite. Foxi riparte a mezzanotte (ora della Thailandia).","Pro: più traduzioni e fino a 5 lingue.","Vedi Pro","Foxi: oggi usate {n}/{n} traduzioni",
"AIUTO","Cosa sa fare Foxi","Foxi traduce ogni messaggio nelle lingue del gruppo.","Scegli le lingue","Imposta il tipo di gruppo: hotel, factory, logistics…","Cambia il tono: formal, clear, casual, auto","Metti in pausa Foxi o riattivalo","Invia una nota al team Foxi","Codici lingua","Foxi: comandi"]
T["pt"] = ["Olá, eu sou o Foxi","Eu traduzo o chat deste grupo, para que todos escrevam no próprio idioma.","Traduzindo agora para","Escolha os idiomas do grupo","Diga ao Foxi que tipo de grupo é este","Converse como sempre. O Foxi responde com a tradução.","Como funciona","Foxi: olá! Escolha os idiomas do grupo",
"PLANO GRÁTIS · HOJE","{n} de {n} usadas","As {n} traduções grátis de hoje acabaram. O Foxi volta à meia-noite (horário da Tailândia).","Pro: mais traduções e até 5 idiomas.","Ver o Pro","Foxi: {n}/{n} traduções usadas hoje",
"AJUDA","O que o Foxi faz","O Foxi traduz cada mensagem para os idiomas do grupo.","Escolher idiomas","Definir o tipo de grupo: hotel, factory, logistics…","Mudar o tom: formal, clear, casual, auto","Pausar o Foxi ou ligar de novo","Enviar uma nota para a equipe Foxi","Códigos de idioma","Foxi: comandos"]
T["ar"] = ["مرحبًا، أنا Foxi","أترجم محادثة هذه المجموعة، ليكتب كل شخص بلغته.","اللغات الحالية","اختر لغات المجموعة","أخبر Foxi بنوع هذه المجموعة","تحدثوا كالمعتاد. يرد Foxi بالترجمة.","كيف يعمل","Foxi: مرحبًا! اختر لغات هذه المجموعة",
"الخطة المجانية · اليوم","تم استخدام {n} من {n}","انتهت الترجمات المجانية الـ {n} لهذا اليوم. يبدأ Foxi من جديد عند منتصف الليل (بتوقيت تايلاند).","Pro: ترجمات أكثر وحتى 5 لغات.","عرض Pro","Foxi: تم استخدام {n}/{n} ترجمة اليوم",
"مساعدة","ما الذي يستطيع Foxi فعله","يترجم Foxi كل رسالة إلى لغات المجموعة.","اختيار اللغات","تحديد نوع المجموعة: hotel، factory، logistics…","تغيير الأسلوب: formal، clear، casual، auto","إيقاف Foxi مؤقتًا أو إعادة تشغيله","إرسال ملاحظة إلى فريق Foxi","رموز اللغات","Foxi: الأوامر"]
T["ne"] = ["नमस्ते, म Foxi हुँ","म यो समूहको च्याट अनुवाद गर्छु, ताकि सबैले आफ्नै भाषामा लेख्न सकून्।","अहिले अनुवाद हुँदै","यो समूहका भाषाहरू छान्नुहोस्","यो कस्तो समूह हो Foxi लाई भन्नुहोस्","सधैं जस्तै च्याट गर्नुहोस्। Foxi ले अनुवादसहित जवाफ दिन्छ।","कसरी काम गर्छ","Foxi: नमस्ते! यो समूहका भाषाहरू छान्नुहोस्",
"निःशुल्क योजना · आज","{n} मध्ये {n} प्रयोग भयो","आजका {n} निःशुल्क अनुवाद सकिए। Foxi मध्यरातमा (थाइल्यान्ड समय) फेरि सुरु हुन्छ।","Pro: धेरै अनुवाद र 5 भाषासम्म।","Pro हेर्नुहोस्","Foxi: आज {n}/{n} अनुवाद प्रयोग भयो",
"सहायता","Foxi ले के गर्न सक्छ","Foxi ले हरेक सन्देशलाई समूहका भाषाहरूमा अनुवाद गर्छ।","भाषाहरू छान्नुहोस्","समूहको प्रकार सेट गर्नुहोस्: hotel, factory, logistics…","टोन बदल्नुहोस्: formal, clear, casual, auto","Foxi रोक्नुहोस् वा फेरि खोल्नुहोस्","Foxi टोलीलाई सन्देश पठाउनुहोस्","भाषा कोड","Foxi: आदेशहरू"]
KEYS += ["savedLabel","savedTitle","savedLanguages","savedType","savedTone","savedPlan","savedFree","savedPro","savedNote","changeSettings","groupSettings","savedAlt"]
X = {
"en":["SETTINGS SAVED","Foxi is set up","Languages","Group type","Tone","Plan","Free · {n} a day","Pro","Anyone in the group can change these.","Change settings","Group settings","Foxi: settings saved"],
"th":["บันทึกการตั้งค่าแล้ว","Foxi พร้อมใช้งาน","ภาษา","ประเภทกลุ่ม","โทน","แพ็กเกจ","ฟรี · วันละ {n} ข้อความ","Pro","ทุกคนในกลุ่มเปลี่ยนการตั้งค่านี้ได้","เปลี่ยนการตั้งค่า","ตั้งค่ากลุ่ม","Foxi: บันทึกการตั้งค่าแล้ว"],
"my":["Setting သိမ်းပြီးပြီ","Foxi အဆင်သင့်ဖြစ်ပြီ","ဘာသာစကား","Group အမျိုးအစား","လေသံ","Plan","အခမဲ့ · တစ်ရက် {n} ခု","Pro","Group ထဲက ဘယ်သူမဆို ဒါတွေကို ပြောင်းလို့ရပါတယ်။","Setting ပြောင်းမယ်","Group Setting","Foxi: Setting သိမ်းပြီးပြီ"],
"zh":["设置已保存","Foxi 已设置好","语言","群类型","语气","方案","免费 · 每天 {n} 条","Pro","群里任何人都可以更改这些设置。","更改设置","群设置","Foxi：设置已保存"],
"zh-tw":["設定已儲存","Foxi 已設定完成","語言","群組類型","語氣","方案","免費 · 每天 {n} 則","Pro","群組裡任何人都可以變更這些設定。","變更設定","群組設定","Foxi：設定已儲存"],
"lo":["ບັນທຶກການຕັ້ງຄ່າແລ້ວ","Foxi ພ້ອມໃຊ້ງານ","ພາສາ","ປະເພດກຸ່ມ","ໂທນ","ແພັກເກດ","ຟຣີ · ມື້ລະ {n} ຂໍ້ຄວາມ","Pro","ທຸກຄົນໃນກຸ່ມປ່ຽນການຕັ້ງຄ່ານີ້ໄດ້.","ປ່ຽນການຕັ້ງຄ່າ","ຕັ້ງຄ່າກຸ່ມ","Foxi: ບັນທຶກການຕັ້ງຄ່າແລ້ວ"],
"km":["បានរក្សាទុកការកំណត់","Foxi រួចរាល់ហើយ","ភាសា","ប្រភេទក្រុម","សម្លេង","គម្រោង","ឥតគិតថ្លៃ · {n} ក្នុងមួយថ្ងៃ","Pro","អ្នកណាក៏បានក្នុងក្រុមអាចប្តូរការកំណត់ទាំងនេះ។","ប្តូរការកំណត់","ការកំណត់ក្រុម","Foxi: បានរក្សាទុកការកំណត់"],
"ja":["設定を保存しました","Foxi の準備ができました","言語","グループの種類","トーン","プラン","無料 · 1日 {n} 件","Pro","グループの誰でも変更できます。","設定を変更","グループ設定","Foxi：設定を保存しました"],
"ko":["설정 저장됨","Foxi 준비 완료","언어","그룹 종류","톤","요금제","무료 · 하루 {n}개","Pro","그룹의 누구나 바꿀 수 있어요.","설정 바꾸기","그룹 설정","Foxi: 설정이 저장됐어요"],
"vi":["ĐÃ LƯU CÀI ĐẶT","Foxi đã sẵn sàng","Ngôn ngữ","Loại nhóm","Giọng điệu","Gói","Miễn phí · {n} mỗi ngày","Pro","Ai trong nhóm cũng có thể thay đổi.","Đổi cài đặt","Cài đặt nhóm","Foxi: đã lưu cài đặt"],
"id":["PENGATURAN DISIMPAN","Foxi sudah siap","Bahasa","Jenis grup","Nada","Paket","Gratis · {n} per hari","Pro","Siapa pun di grup bisa mengubahnya.","Ubah pengaturan","Pengaturan grup","Foxi: pengaturan disimpan"],
"ms":["TETAPAN DISIMPAN","Foxi sudah sedia","Bahasa","Jenis kumpulan","Nada","Pelan","Percuma · {n} sehari","Pro","Sesiapa dalam kumpulan boleh mengubahnya.","Tukar tetapan","Tetapan kumpulan","Foxi: tetapan disimpan"],
"tl":["NA-SAVE ANG SETTINGS","Handa na si Foxi","Mga wika","Uri ng grupo","Tono","Plano","Libre · {n} bawat araw","Pro","Kahit sino sa grupo ay puwedeng magbago nito.","Baguhin","Settings ng grupo","Foxi: na-save ang settings"],
"hi":["सेटिंग्स सेव हो गईं","Foxi तैयार है","भाषाएँ","ग्रुप का प्रकार","टोन","प्लान","फ़्री · रोज़ {n}","Pro","ग्रुप में कोई भी इन्हें बदल सकता है।","सेटिंग्स बदलें","ग्रुप सेटिंग्स","Foxi: सेटिंग्स सेव हो गईं"],
"ru":["НАСТРОЙКИ СОХРАНЕНЫ","Foxi готов","Языки","Тип группы","Тон","Тариф","Бесплатно · {n} в день","Pro","Любой участник группы может их изменить.","Изменить","Настройки группы","Foxi: настройки сохранены"],
"fr":["RÉGLAGES ENREGISTRÉS","Foxi est prêt","Langues","Type de groupe","Ton","Formule","Gratuit · {n} par jour","Pro","Tout le monde dans le groupe peut les modifier.","Modifier","Réglages du groupe","Foxi : réglages enregistrés"],
"de":["EINSTELLUNGEN GESPEICHERT","Foxi ist bereit","Sprachen","Gruppentyp","Ton","Tarif","Kostenlos · {n} pro Tag","Pro","Jeder in der Gruppe kann das ändern.","Ändern","Gruppeneinstellungen","Foxi: Einstellungen gespeichert"],
"es":["AJUSTES GUARDADOS","Foxi está listo","Idiomas","Tipo de grupo","Tono","Plan","Gratis · {n} al día","Pro","Cualquiera del grupo puede cambiarlos.","Cambiar ajustes","Ajustes del grupo","Foxi: ajustes guardados"],
"it":["IMPOSTAZIONI SALVATE","Foxi è pronto","Lingue","Tipo di gruppo","Tono","Piano","Gratis · {n} al giorno","Pro","Chiunque nel gruppo può cambiarle.","Modifica","Impostazioni gruppo","Foxi: impostazioni salvate"],
"pt":["CONFIGURAÇÕES SALVAS","O Foxi está pronto","Idiomas","Tipo de grupo","Tom","Plano","Grátis · {n} por dia","Pro","Qualquer pessoa do grupo pode mudar.","Mudar","Ajustes do grupo","Foxi: configurações salvas"],
"ar":["تم حفظ الإعدادات","Foxi جاهز","اللغات","نوع المجموعة","الأسلوب","الخطة","مجانية · {n} يوميًا","Pro","يمكن لأي شخص في المجموعة تغييرها.","تغيير الإعدادات","إعدادات المجموعة","Foxi: تم حفظ الإعدادات"],
"ne":["सेटिङ सेभ भयो","Foxi तयार छ","भाषाहरू","समूहको प्रकार","टोन","योजना","निःशुल्क · दिनको {n}","Pro","समूहका जो कोहीले यी बदल्न सक्छन्।","सेटिङ बदल्नुहोस्","समूह सेटिङ","Foxi: सेटिङ सेभ भयो"],
}
assert set(X)==set(T),(set(X)^set(T))
for k in T: T[k]=T[k]+X[k]
# Settings saved card, when the change came from Group settings opened from the menu. {name} is the person's LINE name.
KEYS += ["savedBy"]
BY = {"en":"Changed by {name}","th":"เปลี่ยนโดย {name}","my":"{name} က ပြောင်းထားသည်","zh":"由 {name} 更改","zh-tw":"由 {name} 變更","lo":"ປ່ຽນໂດຍ {name}",
"km":"ប្តូរដោយ {name}","ja":"{name} さんが変更","ko":"{name} 님이 변경","vi":"{name} đã thay đổi","id":"Diubah oleh {name}","ms":"Ditukar oleh {name}",
"tl":"Binago ni {name}","hi":"{name} ने बदला","ru":"Изменил(а): {name}","fr":"Modifié par {name}","de":"Geändert von {name}","es":"Cambiado por {name}",
"it":"Modificato da {name}","pt":"Alterado por {name}","ar":"غيّرها {name}","ne":"{name} ले बदल्नुभयो"}
assert set(BY)==set(T)
for k in T: T[k]=T[k]+[BY[k]]
for k,v in T.items(): assert len(v)==len(KEYS),(k,len(v))
out=['/**',
' * The words on Foxi\'s cards (Flex messages), in every language Foxi translates into.',
' * Written once in English and translated ahead of time; the bot never translates card text live.',
' * Commands and the words after them (/type hotel, /tone formal) stay in English: that is what people type.',
' * Needs a native-speaker check before launch: Thai, Myanmar, Japanese, Chinese (both). See docs/plans/flex-messages.md.',
' * {n} is filled in with a number.',
' * Generated by scripts/gen-card-text.py (python3 scripts/gen-card-text.py src/cardText.ts): edit the text there.',
' */',
'export interface CardText {']
out+= [f'  {k}: string;' for k in KEYS]
out+=['}','','export const CARD_TEXT: Record<string, CardText> = {']
for lang,vals in T.items():
    out.append(f'  {json.dumps(lang)}: {{')
    for k,v in zip(KEYS,vals): out.append(f'    {k}: {json.dumps(v, ensure_ascii=False)},')
    out.append('  },')
out.append('};')
open(sys.argv[1],'w').write("\n".join(out)+"\n")
print(len(T),"languages")
