/**
 * CareInn's default TV channels: the free-to-air list the CareInn site runs today
 * (UDP multicast on the hospital network). Logos are served by this dashboard
 * from public/channels/careinn/. Hospitals edit their own list in Channels Manager.
 */
export interface DefaultChannel {
  id: string;
  nameEn: string;
  nameAr: string;
  channelType: string;
  channelUrl: string;
  imageUrl: string;
}

export const CAREINN_CHANNELS: DefaultChannel[] = [
  {"id": "ch-saudi-tv", "nameEn": "Saudi TV", "nameAr": "السعودية", "channelType": "General", "channelUrl": "udp://@224.2.2.3:3052", "imageUrl": "/channels/careinn/saudi-tv.png"},
  {"id": "ch-saudi-sunnah", "nameEn": "Saudi Sunnah", "nameAr": "السنة النبوية", "channelType": "Religious", "channelUrl": "udp://@224.2.2.10:3052", "imageUrl": "/channels/careinn/saudi-sunnah.png"},
  {"id": "ch-ksa-sports-2", "nameEn": "KSA SPORTS 2", "nameAr": "السعودية الرياضية 2", "channelType": "Sports", "channelUrl": "udp://@224.2.2.12:3052", "imageUrl": "/channels/careinn/ksa-sports-2.png"},
  {"id": "ch-saudi-ch-for-quran", "nameEn": "Saudi CH For Quran", "nameAr": "القران الكريم", "channelType": "Religious", "channelUrl": "udp://@224.2.2.9:3052", "imageUrl": "/channels/careinn/saudi-ch-for-quran.png"},
  {"id": "ch-al-arabiya", "nameEn": "Al Arabiya", "nameAr": "العربية", "channelType": "News", "channelUrl": "udp://@224.2.2.16:3052", "imageUrl": "/channels/careinn/al-arabiya.png"},
  {"id": "ch-thikrayat", "nameEn": "Thikrayat", "nameAr": "ذكريات", "channelType": "Entertainment", "channelUrl": "udp://@224.2.2.4:3052", "imageUrl": "/channels/careinn/thikrayat.jpg"},
  {"id": "ch-sbc", "nameEn": "SBC", "nameAr": "SBC", "channelType": "Entertainment", "channelUrl": "udp://@224.2.2.5:3052", "imageUrl": "/channels/careinn/sbc.jpg"},
  {"id": "ch-mbc1", "nameEn": "MBC1", "nameAr": "MBC1", "channelType": "Entertainment", "channelUrl": "udp://@224.2.2.6:3052", "imageUrl": "/channels/careinn/mbc1.jpg"},
  {"id": "ch-al-ekhbaria", "nameEn": "Al Ekhbaria", "nameAr": "الإخبارية", "channelType": "News", "channelUrl": "udp://@224.2.2.7:3052", "imageUrl": "/channels/careinn/al-ekhbaria.png"},
  {"id": "ch-ksa-sports-1", "nameEn": "KSA SPORTS 1", "nameAr": "السعودية الرياضية 1", "channelType": "Sports", "channelUrl": "udp://@224.2.2.11:3052", "imageUrl": "/channels/careinn/ksa-sports-1.png"},
  {"id": "ch-mbc-4", "nameEn": "MBC 4", "nameAr": "MBC 4", "channelType": "Entertainment", "channelUrl": "udp://@224.2.2.17:3052", "imageUrl": "/channels/careinn/mbc-4.png"},
  {"id": "ch-mbc-drama", "nameEn": "MBC Drama", "nameAr": "MBC Drama", "channelType": "Entertainment", "channelUrl": "udp://@224.2.2.18:3052", "imageUrl": "/channels/careinn/mbc-drama.png"},
  {"id": "ch-mbc-bollywood", "nameEn": "MBC Bollywood", "nameAr": "MBC Bollywood", "channelType": "Entertainment", "channelUrl": "udp://@224.2.2.19:3052", "imageUrl": "/channels/careinn/mbc-bollywood.png"},
  {"id": "ch-mbc-2", "nameEn": "MBC 2", "nameAr": "MBC 2", "channelType": "Entertainment", "channelUrl": "udp://@224.2.2.20:3052", "imageUrl": "/channels/careinn/mbc-2.png"},
  {"id": "ch-mbc-action", "nameEn": "MBC Action", "nameAr": "MBC Action", "channelType": "Entertainment", "channelUrl": "udp://@224.2.2.21:3052", "imageUrl": "/channels/careinn/mbc-action.png"},
  {"id": "ch-mbc-3", "nameEn": "MBC 3", "nameAr": "MBC 3", "channelType": "Kids", "channelUrl": "udp://@224.2.2.22:3052", "imageUrl": "/channels/careinn/mbc-3.png"},
  {"id": "ch-mbc-masr-hd", "nameEn": "MBC Masr HD", "nameAr": "MBC Masr HD", "channelType": "Entertainment", "channelUrl": "udp://@224.2.2.23:3052", "imageUrl": "/channels/careinn/mbc-masr-hd.png"},
  {"id": "ch-thmanyah", "nameEn": "thmanyah", "nameAr": "ثمانية", "channelType": "General", "channelUrl": "udp://@224.2.2.24:3052", "imageUrl": "/channels/careinn/thmanyah.jpg"},
  {"id": "ch-abu-dhabi-tv-hd", "nameEn": "Abu Dhabi TV HD", "nameAr": "قناة أبوظبي HD", "channelType": "Entertainment", "channelUrl": "udp://@224.2.2.27:3052", "imageUrl": "/channels/careinn/abu-dhabi-tv-hd.png"},
  {"id": "ch-al-emarat-tv-hd", "nameEn": "Al Emarat TV HD", "nameAr": "Al Emarat TV HD", "channelType": "Entertainment", "channelUrl": "udp://@224.2.2.28:3052", "imageUrl": "/channels/careinn/al-emarat-tv-hd.png"},
  {"id": "ch-majd-kids-tv-hd", "nameEn": "Majd Kids TV HD", "nameAr": "قناة ماجد للأطفال", "channelType": "Kids", "channelUrl": "https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8", "imageUrl": "/channels/careinn/majd-kids-tv-hd.png"},
  {"id": "ch-careinn", "nameEn": "CareInn", "nameAr": "كيرإن", "channelType": "News", "channelUrl": "https://control.careinn.com/api/cdn/channel/videos/693ed26c270e40109e2be220f91a1157.mp4", "imageUrl": "/channels/careinn/careinn.png"},
];
