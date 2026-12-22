/**
 * DEMO DATA — used only until the admin backend exists.
 * Every value here is fictional. No real endpoints, keys, patients or devices.
 */
import { DEVICE_TEMPLATES } from '../../data/deviceTemplates';
import type { AdminDb, Device, DeviceType, PatientSegment, SoftwareVersion } from './types';

const d = (offsetDays: number) => {
  const t = new Date();
  t.setDate(t.getDate() + offsetDays);
  return t.toISOString().slice(0, 10);
};
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

/** The sites, one per hospital sign-in (ids match the bedside hospital configs). */
export const ORGS = [
  { id: 'org-demo', code: 'CI-DEMO', name: 'CareInn Demo', nameAr: 'كير إن التجريبي', city: 'Riyadh', status: 'active', deploymentType: 'hybrid' },
  { id: 'burjeel', code: 'BURJEEL', name: 'Burjeel Hospital', nameAr: 'مستشفى برجيل', city: 'Abu Dhabi', status: 'active', deploymentType: 'on-premise' },
  { id: 'dallah', code: 'DALLAH', name: 'Dallah Hospital', nameAr: 'مستشفى دله', city: 'Riyadh', status: 'active', deploymentType: 'on-premise' },
  { id: 'slh', code: 'SLH', name: 'Saint Louis Hospital', nameAr: 'مستشفى سان لويس', city: 'Beirut', status: 'active', deploymentType: 'on-premise' },
  { id: 'caremed', code: 'CAREMED', name: 'Care Medical', nameAr: 'رعاية الطبية', city: 'Riyadh', status: 'active', deploymentType: 'on-premise' },
  { id: 'dsfh', code: 'DSFH', name: 'Dr. Soliman Fakeeh Hospital', nameAr: 'مستشفى الدكتور سليمان فقيه', city: 'Jeddah', status: 'active', deploymentType: 'on-premise' },
  // Fakeeh's Riyadh hospital: its own site (own devices and TV look), same brand as Jeddah.
  { id: 'dsfh-riyadh', code: 'DSFH-RUH', name: 'Dr. Soliman Fakeeh Hospital Riyadh', nameAr: 'مستشفى الدكتور سليمان فقيه الرياض', city: 'Riyadh', status: 'active', deploymentType: 'on-premise' },
  { id: 'andalusia', code: 'AND-JED', name: 'Andalusia Hospital Jeddah', nameAr: 'مستشفى أندلسية جدة', city: 'Jeddah', status: 'active', deploymentType: 'on-premise' },
  // BITS Arabia's own offices, not a hospital: its TVs and meeting rooms.
  { id: 'bits-arabia', code: 'BITS', name: 'BITS Arabia', nameAr: 'بيتس أرابيا', city: 'Jeddah', status: 'active', deploymentType: 'hybrid' },
  { id: 'imc', code: 'IMC', name: 'International Medical Center', nameAr: 'المركز الطبي الدولي', city: 'Jeddah', status: 'active', deploymentType: 'on-premise' },
  { id: 'hmg', code: 'HMG', name: 'Dr. Sulaiman Al Habib Hospital', nameAr: 'مستشفى د. سليمان الحبيب', city: 'Riyadh', status: 'active', deploymentType: 'on-premise' },
  { id: 'pnu', code: 'KAAUH', name: 'King Abdullah bin Abdulaziz University Hospital (PNU)', nameAr: 'مستشفى الملك عبدالله بن عبدالعزيز الجامعي', city: 'Riyadh', status: 'active', deploymentType: 'on-premise' },
] as const;

/** The CareInn TV app for Android TV and set-top boxes (D:\\downloads\\CareInnTV, 2.1.1). It shows tv.careinn.com
 *  and plays the site's channels full screen. The APK (about 120 MB) is not on this server: Download says so. */
export const CARETV_211: SoftwareVersion = {
  id: 'sw-tv-211', product: 'caretv', appName: 'CareInn TV (Android TV)', packageName: 'com.careinn.tv', versionName: '2.1.1',
  versionCode: 8, packageType: 'apk-tv', sizeBytes: 121_893_242, fileName: 'CareInnTV-2.1.1-armeabi-v7a.apk', uploadedAt: '2026-12-21',
  uploadedBy: 'release@careinn', channel: 'testing', minAndroid: '8',
  releaseNotes: 'The CareInn TV screens on Android TV and set-top boxes; channels from the dashboard; full-screen player for Full HD and 4K.',
};

function makeDevices(): Device[] {
  const out: Device[] = [];
  const types: DeviceType[] = ['bedside', 'bedside', 'bedside', 'nurse-station', 'tv'];
  const models: Record<DeviceType, string> = { bedside: 'Barco JAO15', 'nurse-station': 'NS-22 Panel', tv: 'Smart TV 55"', signage: 'Signage 43"', 'set-top-box': 'Android set-top box' };
  const plan: [string | null, number][] = [['org-demo', 18], ['dallah', 24], ['imc', 8], [null, 6]];
  let n = 1;
  for (const [orgId, count] of plan) {
    for (let i = 0; i < count; i++, n++) {
      const type = types[i % types.length];
      const registered = orgId !== null && i % 9 !== 8;
      const online = registered && i % 4 !== 3;
      out.push({
        id: `dev-${n}`,
        deviceId: `${type === 'tv' ? 'CTV' : type === 'nurse-station' ? 'NS' : 'CI15'}-${String(n).padStart(4, '0')}`,
        serial: `SN${(240000 + n * 37).toString(36).toUpperCase()}`,
        type,
        model: models[type],
        androidVersion: type === 'tv' ? '11' : i % 3 ? '12' : '10',
        careinnVersion: type === 'nurse-station' ? (i % 2 ? '2.4.0' : '2.3.1') : i % 5 === 0 ? '1.18.0' : i % 3 ? '1.20.0' : '1.19.2',
        ip: `10.${orgId ? (orgId === 'org-demo' ? 10 : orgId === 'dallah' ? 20 : 30) : 99}.${1 + Math.floor(i / 20)}.${10 + (i % 200)}`,
        orgId,
        registered,
        online,
        proxyRegistered: registered && i % 6 !== 5,
        lastSeen: registered ? ago(online ? (i % 5) + 1 : 60 * (i + 2)) : null,
        building: orgId ? `Building ${'ABC'[i % 3]}` : '',
        floor: orgId ? `Floor ${1 + (i % 4)}` : '',
        room: orgId ? `${100 + i * 2}` : '',
        bed: orgId && type === 'bedside' ? (i % 2 ? 'B' : 'A') : '',
        groupIds: [],
      });
    }
  }
  return out;
}

const field = (id: string, code: string, nameEn: string, nameAr: string, required = false, children?: PatientSegment['fields']) =>
  ({ id, code, nameEn, nameAr, required, children });

/** HL7 v2 ADT segments the bedside app already renders (see nurse PatientProfileTab). */
const SEGMENTS: PatientSegment[] = [
  { id: 'seg-evn', code: 'EVN', nameEn: 'Event Type', nameAr: 'نوع الحدث', required: true, fields: [
    field('evn-1', 'EVN.1', 'Event type code', 'رمز نوع الحدث', true),
    field('evn-2', 'EVN.2', 'Recorded date/time', 'تاريخ التسجيل', true),
  ] },
  { id: 'seg-msh', code: 'MSH', nameEn: 'Message Header', nameAr: 'ترويسة الرسالة', required: true, fields: [
    field('msh-9', 'MSH.9', 'Message type', 'نوع الرسالة', true),
    field('msh-10', 'MSH.10', 'Message control ID', 'معرّف الرسالة', true),
  ] },
  { id: 'seg-pid', code: 'PID', nameEn: 'Patient Identification', nameAr: 'تعريف المريض', required: true, fields: [
    field('pid-3', 'PID.3', 'Patient ID (MRN)', 'رقم الملف الطبي', true),
    field('pid-5', 'PID.5', 'Patient name', 'اسم المريض', true, [
      field('pid-5-1', 'PID.5.1', 'Family name', 'اسم العائلة', true),
      field('pid-5-2', 'PID.5.2', 'Given name', 'الاسم الأول', true),
    ]),
    field('pid-7', 'PID.7', 'Date of birth', 'تاريخ الميلاد'),
    field('pid-8', 'PID.8', 'Gender', 'الجنس'),
    field('pid-15', 'PID.15', 'Primary language', 'اللغة الأساسية'),
  ] },
  { id: 'seg-pv1', code: 'PV1', nameEn: 'Patient Visit', nameAr: 'زيارة المريض', required: true, fields: [
    field('pv1-3', 'PV1.3', 'Assigned location (room/bed)', 'الموقع المخصص', true),
    field('pv1-7', 'PV1.7', 'Attending doctor', 'الطبيب المعالج'),
    field('pv1-44', 'PV1.44', 'Admit date/time', 'تاريخ الدخول', true),
  ] },
  { id: 'seg-al1', code: 'AL1', nameEn: 'Patient Allergy', nameAr: 'حساسية المريض', required: false, fields: [
    field('al1-3', 'AL1.3', 'Allergen', 'مسبب الحساسية'),
    field('al1-4', 'AL1.4', 'Severity', 'الشدة'),
  ] },
  { id: 'seg-nk1', code: 'NK1', nameEn: 'Next of Kin', nameAr: 'أقرب الأقارب', required: false, fields: [
    field('nk1-2', 'NK1.2', 'Name', 'الاسم'),
    field('nk1-3', 'NK1.3', 'Relationship', 'صلة القرابة'),
    field('nk1-5', 'NK1.5', 'Phone', 'الهاتف'),
  ] },
  { id: 'seg-in1', code: 'IN1', nameEn: 'Insurance', nameAr: 'التأمين', required: false, fields: [
    field('in1-4', 'IN1.4', 'Insurance company', 'شركة التأمين'),
    field('in1-36', 'IN1.36', 'Policy number', 'رقم الوثيقة'),
  ] },
  { id: 'seg-obr', code: 'OBR', nameEn: 'Observation Request', nameAr: 'طلب الفحص', required: false, fields: [
    field('obr-4', 'OBR.4', 'Universal service ID', 'رمز الخدمة'),
  ] },
  { id: 'seg-obx', code: 'OBX', nameEn: 'Observation Result', nameAr: 'نتيجة الفحص', required: false, fields: [
    field('obx-3', 'OBX.3', 'Observation identifier', 'معرّف الفحص'),
    field('obx-5', 'OBX.5', 'Observation value', 'قيمة الفحص'),
  ] },
];

export function buildSeed(): AdminDb {
  // Demo devices were removed: the admin lists only real terminals that were registered.
  const devices: Device[] = [];
  void makeDevices;
  const groups = ORGS.flatMap(o => [
    { id: `${o.id}-g-general`, orgId: o.id, code: 'GEN', name: 'General', description: 'General wards', active: true },
    { id: `${o.id}-g-inpatient`, orgId: o.id, code: 'INP', name: 'Inpatient', description: 'Inpatient rooms', active: true },
    { id: `${o.id}-g-vip`, orgId: o.id, code: 'VIP', name: 'VIP', description: 'VIP suites', active: true },
    { id: `${o.id}-g-ns`, orgId: o.id, code: 'NS', name: 'Nurse Station', description: 'Nurse station terminals', active: true },
  ]);
  devices.forEach((dv, i) => {
    if (!dv.orgId) return;
    const g = dv.type === 'nurse-station' ? 'ns' : i % 7 === 0 ? 'vip' : i % 2 ? 'inpatient' : 'general';
    dv.groupIds = [`${dv.orgId}-g-${g}`];
  });

  const assets = [
    { id: 'as-quran', type: 'android-app', nameEn: 'Quran', nameAr: 'القرآن', description: 'Quran reader', icon: '📖', packageName: 'com.demo.quran', version: '3.2', source: 'quran.apk', available: true },
    { id: 'as-chess', type: 'apk', nameEn: 'Chess', nameAr: 'الشطرنج', description: 'Offline chess', icon: '♟️', packageName: 'com.demo.chess', version: '1.4', source: 'chess.apk', available: true },
    { id: 'as-sudoku', type: 'apk', nameEn: 'Sudoku', nameAr: 'سودوكو', description: 'Puzzle game', icon: '🔢', packageName: 'com.demo.sudoku', version: '2.0', source: 'sudoku.apk', available: true },
    { id: 'as-rights', type: 'pdf', nameEn: 'Patient Rights', nameAr: 'حقوق المريض', description: 'Patient rights & responsibilities', icon: '📄', source: 'patient-rights.pdf', available: true },
    { id: 'as-guide', type: 'pdf', nameEn: 'Discharge Guide', nameAr: 'دليل الخروج', description: 'What to expect when going home', icon: '📄', source: 'discharge-guide.pdf', available: true },
    { id: 'as-news', type: 'url', nameEn: 'News Portal', nameAr: 'بوابة الأخبار', description: 'Example news site', icon: '📰', source: 'https://example.com/news', available: true },
    { id: 'as-meet', type: 'web-app', nameEn: 'Video Meeting', nameAr: 'اجتماع مرئي', description: 'Family video calls', icon: '🎥', source: 'https://example.com/meet', available: true },
    { id: 'as-edu', type: 'web-app', nameEn: 'Health Education', nameAr: 'التثقيف الصحي', description: 'Education library', icon: '🎓', source: 'https://example.com/edu', available: false },
  ] as AdminDb['assets'];

  const categories = [
    ['games', 'Games', 'الألعاب', '🎮', ['as-chess', 'as-sudoku']],
    ['religious', 'Religious services', 'الخدمات الدينية', '🕌', ['as-quran']],
    ['social', 'Social', 'التواصل', '💬', ['as-meet']],
    ['call', 'Call', 'الاتصال', '📞', []],
    ['entertainment', 'Entertainment', 'الترفيه', '🎬', ['as-news']],
    ['careinn', 'CareInn services', 'خدمات كير إن', '🏥', []],
    ['tools', 'Tools', 'الأدوات', '🧰', []],
    ['medical', 'Medical information', 'المعلومات الطبية', '🩺', ['as-rights', 'as-guide', 'as-edu']],
    ['livetv', 'Live TV', 'البث المباشر', '📺', []],
  ].map(([key, en, ar, icon, ids], i) => ({
    id: `cat-${key}`, key: key as string, nameEn: en as string, nameAr: ar as string,
    descEn: `${en} on the patient screen`, descAr: ar as string, icon: icon as string,
    active: true, order: i + 1, assetIds: ids as string[],
  }));

  const channelCategories = ['General', 'Entertainment', 'News', 'Religious', 'Sports', 'Kids'];
  const channels = Array.from({ length: 28 }, (_, i) => {
    const cat = channelCategories[i % channelCategories.length];
    return {
      id: `ch-${i + 1}`,
      logo: ['📺', '🎭', '🗞️', '🕋', '⚽', '🧸'][i % 6],
      nameEn: `${cat} ${Math.floor(i / 6) + 1}`,
      nameAr: `قناة ${i + 1}`,
      category: cat,
      streamUrl: `udp://239.0.0.${i + 1}:1234`,
      available: i !== 27,
    };
  });

  const orgChannels = ORGS.flatMap(o =>
    channels.slice(0, o.id === 'imc' ? 12 : 28).map((c, i) => ({ orgId: o.id, channelId: c.id, active: i % 9 !== 4 })));

  const templates = DEVICE_TEMPLATES.map(t => ({
    id: t.id, name: t.name, deviceType: t.device, thumbnail: t.thumbnail, description: t.description,
  }));

  const configDefs: AdminDb['configDefs'] = [
    { key: 'kioskMode', label: 'Kiosk Mode', description: 'Locks the terminal to the CareInn app. Patients cannot leave to Android.', kind: 'boolean', defaultValue: true },
    { key: 'floatingButton', label: 'Floating Button', description: 'Shows a floating button that returns to the CareInn home screen from any app.', kind: 'boolean', defaultValue: true },
    { key: 'serviceAvailability', label: 'Service Availability', description: 'Shows whether each service is currently available.', kind: 'boolean', defaultValue: true },
    { key: 'hl7ForService', label: 'HL7 Protocol For Service', description: 'Sends service requests to the HIS over HL7.', kind: 'boolean', defaultValue: false },
    { key: 'eBridge', label: 'E-Bridge', description: 'Connects the terminal to E-Bridge.', kind: 'boolean', defaultValue: false },
    { key: 'prayerWidget', label: 'Prayer Widget', description: 'Shows prayer times on the home screen.', kind: 'boolean', defaultValue: true },
    { key: 'servicesWidget', label: 'Services', description: 'Shows the services section.', kind: 'boolean', defaultValue: true },
    { key: 'weatherWidget', label: 'Weather', description: 'Shows the weather on the home screen.', kind: 'boolean', defaultValue: true },
    { key: 'notificationsBell', label: 'Notifications Bell', description: 'Shows the notifications bell.', kind: 'boolean', defaultValue: true },
    { key: 'syncButton', label: 'Sync Button', description: 'Shows the manual sync button.', kind: 'boolean', defaultValue: true },
    { key: 'allowExternalApps', label: 'External apps', description: 'Allows apps from the asset library to open on the terminal.', kind: 'boolean', defaultValue: true },
    { key: 'screenOffMinutes', label: 'Screen off after (minutes)', description: 'Turns the screen off after this many idle minutes. 0 keeps it on.', kind: 'number', defaultValue: 30 },
    { key: 'nightPowerMode', label: 'Night power mode', description: 'How the terminal behaves overnight.', kind: 'select', options: ['Keep on', 'Dim', 'Screen off'], defaultValue: 'Dim' },
    { key: 'scheduledReboot', label: 'Scheduled reboot time', description: 'Daily reboot time (HH:MM). Leave empty to disable.', kind: 'text', defaultValue: '' },
    { key: 'defaultLanguage', label: 'Default language', description: 'Language shown when a patient is admitted.', kind: 'select', options: ['English', 'Arabic', 'Urdu'], defaultValue: 'Arabic' },
    { key: 'helpPdf', label: 'Help document', description: 'PDF opened from the help button.', kind: 'reference', reference: 'asset', defaultValue: null },
    { key: 'primaryServer', label: 'Primary server', description: 'Server the terminals talk to first.', kind: 'reference', reference: 'server', defaultValue: null },
  ];

  const now = new Date().toISOString();

  return {
    version: 1,
    organizations: ORGS.map(o => ({ ...o, createdAt: d(-200), demo: o.id === 'org-demo' })) as AdminDb['organizations'],
    subscriptions: [
      { id: 'sub-1', orgId: 'org-demo', product: 'bedside', allowedDevices: 1000, startDate: d(-300), expiryDate: d(65) },
      { id: 'sub-2', orgId: 'org-demo', product: 'nurse-station', allowedDevices: 50, startDate: d(-300), expiryDate: d(65) },
      { id: 'sub-3', orgId: 'dallah', product: 'bedside', allowedDevices: 30, startDate: d(-400), expiryDate: d(20) },
      { id: 'sub-4', orgId: 'dallah', product: 'tv', allowedDevices: 10, startDate: d(-400), expiryDate: d(20) },
      { id: 'sub-5', orgId: 'imc', product: 'bedside', allowedDevices: 10, startDate: d(-30), expiryDate: d(-2) },
    ],
    devices,
    assets,
    orgAssets: ORGS.flatMap(o => assets.map((a, i) => ({ orgId: o.id, assetId: a.id, active: (i + o.id.length) % 4 !== 0 }))),
    categories,
    orgCategories: [],
    channels,
    channelCategories,
    orgChannels,
    services: [
      { id: 'svc-weather', name: 'Weather', type: 'Weather', endpoint: 'https://api.example.com/weather', authType: 'api-key', hasSecret: true, enabled: true, connection: 'unknown', lastSuccess: null },
      { id: 'svc-prayer', name: 'Prayer times', type: 'Prayer times', endpoint: 'https://api.aladhan.com/v1/timingsByCity', authType: 'none', hasSecret: false, enabled: true, connection: 'unknown', lastSuccess: null },
      { id: 'svc-news', name: 'News feed', type: 'News', endpoint: 'https://api.example.com/news', authType: 'api-key', hasSecret: false, enabled: false, connection: 'unknown', lastSuccess: null },
    ],
    orgServices: ORGS.flatMap(o => [{ orgId: o.id, serviceId: 'svc-weather', enabled: true }, { orgId: o.id, serviceId: 'svc-prayer', enabled: true }]),
    tourSteps: [
      { id: 'tour-1', orgId: 'org-demo', order: 1, titleEn: 'Welcome', titleAr: 'مرحبا', bodyEn: 'How to use your bedside screen.', mediaUrl: '', active: true },
      { id: 'tour-2', orgId: 'org-demo', order: 2, titleEn: 'Call the nurse', titleAr: 'نداء الممرضة', bodyEn: 'Tap Call to reach your nurse.', mediaUrl: '', active: true },
      { id: 'tour-3', orgId: 'org-demo', order: 3, titleEn: 'Order a meal', titleAr: 'طلب وجبة', bodyEn: 'Choose meals from Meal Ordering.', mediaUrl: '', active: false },
    ],
    templates,
    orgTemplates: ORGS.flatMap(o => [
      { orgId: o.id, templateId: 'careinn15-layout1', active: true, groupIds: [] },
      { orgId: o.id, templateId: 'caretv-layout1', active: o.id !== 'imc', groupIds: [] },
    ]),
    software: [
      { id: 'sw-163', product: 'careinn', appName: 'CareInn', packageName: 'com.careinn.bedside', versionName: '1.6.3', versionCode: 10603, packageType: 'apk', downloadUrl: '/apps/careinn_1.6.3.apk', sizeBytes: 0, fileName: 'careinn_1.6.3.apk', uploadedAt: d(0), uploadedBy: 'release@careinn', channel: 'stable', minAndroid: '', releaseNotes: '' },
      { id: 'sw-1', product: 'careinn', appName: 'CareInn Bedside', packageName: 'com.careinn.bedside', versionName: '1.20.0', versionCode: 120, sizeBytes: 48_300_000, fileName: 'careinn-1.20.0.apk', uploadedAt: d(-3), uploadedBy: 'release@careinn (demo)', channel: 'stable', minAndroid: '10', releaseNotes: 'Onboarding updates' },
      { id: 'sw-2', product: 'careinn', appName: 'CareInn Bedside', packageName: 'com.careinn.bedside', versionName: '1.19.2', versionCode: 119, sizeBytes: 47_900_000, fileName: 'careinn-1.19.2.apk', uploadedAt: d(-20), uploadedBy: 'release@careinn (demo)', channel: 'stable', minAndroid: '10', releaseNotes: 'Fixes' },
      { id: 'sw-3', product: 'careinn', appName: 'CareInn Bedside', packageName: 'com.careinn.bedside', versionName: '1.21.0-beta', versionCode: 121, sizeBytes: 48_800_000, fileName: 'careinn-1.21.0-beta.apk', uploadedAt: d(-1), uploadedBy: 'release@careinn (demo)', channel: 'testing', minAndroid: '11', releaseNotes: 'Wallpaper timeline' },
      CARETV_211,
      { id: 'sw-4', product: 'nurse-station', appName: 'CareInn Nurse Station', packageName: 'com.careinn.nursestation', versionName: '2.4.0', versionCode: 240, sizeBytes: 31_200_000, fileName: 'ns-2.4.0.apk', uploadedAt: d(-9), uploadedBy: 'release@careinn (demo)', channel: 'stable', minAndroid: '10', releaseNotes: '' },
      { id: 'sw-5', product: 'nurse-station', appName: 'CareInn Nurse Station', packageName: 'com.careinn.nursestation', versionName: '2.3.1', versionCode: 231, sizeBytes: 30_900_000, fileName: 'ns-2.3.1.apk', uploadedAt: d(-40), uploadedBy: 'release@careinn (demo)', channel: 'deprecated', minAndroid: '10', releaseNotes: '' },
    ],
    deployments: [],
    configDefs,
    orgConfigs: [
      { orgId: 'org-demo', key: 'kioskMode', value: true, version: 3, updatedAt: d(-5), sync: 'applied' },
      { orgId: 'org-demo', key: 'screenOffMinutes', value: 20, version: 2, updatedAt: d(-5), sync: 'pending' },
      { orgId: 'dallah', key: 'floatingButton', value: false, version: 1, updatedAt: d(-12), sync: 'applied' },
    ],
    servers: [
      { id: 'srv-1', orgId: 'dallah', kind: 'on-premise', name: 'Dallah Proxy', role: 'Proxy', host: '10.20.0.5', port: 8443, active: true, priority: 1, health: 'unknown', lastCheck: null },
      { id: 'srv-2', orgId: 'org-demo', kind: 'on-premise', name: 'Demo Proxy', role: 'Proxy', host: '10.10.0.5', port: 8443, active: true, priority: 1, health: 'unknown', lastCheck: null },
      { id: 'srv-3', orgId: 'dallah', kind: 'backup', name: 'Dallah Failover', role: 'Service failover', host: '10.20.0.6', port: 8443, active: true, priority: 2, health: 'unknown', lastCheck: null },
    ],
    patientSegments: SEGMENTS,
    orgPatientSettings: [],
    groups,
    users: [
      { id: 'u-1', email: 'admin@careinn.demo', name: 'Central Admin', orgIds: [], role: 'super-admin', active: true, invitedAt: d(-300) },
      { id: 'u-2', email: 'it@dallah.com', name: 'Dallah IT', orgIds: ['dallah'], role: 'it-admin', active: true, invitedAt: d(-100) },
      { id: 'u-3', email: 'content@dallah.com', name: 'Dallah Content', orgIds: ['dallah'], role: 'content-manager', active: true, invitedAt: d(-80) },
      { id: 'u-4', email: 'viewer@imc.com', name: 'IMC Viewer', orgIds: ['imc'], role: 'read-only', active: false, invitedAt: d(-10) },
    ],
    audit: [
      { id: 'log-0', at: now, actor: 'system', orgId: null, action: 'Demo data loaded', resource: 'Admin store', result: 'success' },
    ],
  };
}
