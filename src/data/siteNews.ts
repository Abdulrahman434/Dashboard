/** News Feed starting items for sites with news of their own; other sites start from the samples in NewsFeedPage.
 *  BITS Arabia: from bitsarabia.com/news-events. */
export interface StarterNews {
  id: string; type: 'manual' | 'rss'; title: string; selected: boolean;
  englishDescription?: string; arabicDescription?: string; feedUrlEn?: string; feedUrlAr?: string; siteNews?: boolean;
}

export const SITE_NEWS: Record<string, StarterNews[]> = {
  'bits-arabia': [
    {
      id: 'bits-stakeholder-2025', type: 'manual', title: 'The Stakeholder Gathering 2025, Riyadh', selected: false,
      englishDescription: 'BITS Arabia took part in The Stakeholder Gathering 2025 in Riyadh, meeting operators, partners and industry leaders to discuss the future of hospitality in Saudi Arabia.',
      arabicDescription: 'شاركت بيتس أرابيا في ملتقى The Stakeholder Gathering 2025 بالرياض، والتقت بالمشغلين والشركاء وقادة القطاع لمناقشة مستقبل الضيافة في المملكة العربية السعودية.',
    },
    {
      id: 'bits-ihg-tech-2025', type: 'manual', title: 'IHG Hotels & Resorts Technology Conference 2025, Istanbul', selected: false,
      englishDescription: 'As a Managed Service Provider for IHG, BITS Arabia joined the IHG Hotels & Resorts Technology Conference 2025 in Istanbul and met IHG hotels from around the world.',
      arabicDescription: 'بصفتها مزود خدمات مُدارة لمجموعة IHG، شاركت بيتس أرابيا في مؤتمر IHG للتقنية 2025 في إسطنبول، والتقت بفنادق المجموعة من مختلف أنحاء العالم.',
    },
    {
      id: 'bits-bab-samhan', type: 'manual', title: 'Bab Samhan Heritage Hotel Project', selected: false,
      englishDescription: 'BITS Arabia was awarded the full ICT scope at the Bab Samhan Heritage Hotel: IoT solutions for over 135 guest rooms and AV systems for the meeting rooms and ballrooms.',
      arabicDescription: 'فازت بيتس أرابيا بكامل نطاق تقنية المعلومات والاتصالات في فندق باب سمحان التراثي: حلول إنترنت الأشياء لأكثر من 135 غرفة، وأنظمة صوتية ومرئية لقاعات الاجتماعات والاحتفالات.',
    },
    { id: 'bits-rss', type: 'rss', title: 'BITS Arabia News', feedUrlEn: 'https://bitsarabia.com/feed/', feedUrlAr: 'https://bitsarabia.com/feed/', siteNews: true, selected: false },
  ],
};
