/**
 * What CareMe can show: its categories, the details in each, and the code that says where each detail comes from.
 *
 * Codes shared with Moments are the same ones (HIS_PARAMS in moments/catalog.ts: {patientName}, {doctorName} …).
 * `on` = the screens that have the detail today. The key of a detail in `sections_hidden` is careme.<category>.<detail>
 * (services/screenSections.ts); the bedside and the TV read the same ids.
 */
import { HIS_PARAMS } from '../moments/catalog';
import type { Platform } from '../moments/types';

export type CareMeSource = 'his' | 'nurse' | 'patient' | 'careinn';
export const SOURCE_LABEL: Record<CareMeSource, string> = {
  his: 'Hospital system',
  nurse: 'Nurse Station',
  patient: 'The patient, on the screen',
  careinn: 'CareInn (built in)',
};

export interface CareMeDetail {
  id: string;
  en: string;
  ar: string;
  code: string;
  source: CareMeSource;
  /** Position in the hospital system's message. */
  hl7?: string;
  /** Where it is read or worked out from. */
  from?: string;
  on: Platform[];
}
export interface CareMeCategory { id: string; en: string; ar: string; details: CareMeDetail[] }

const BOTH: Platform[] = ['bedside', 'tv'], BED: Platform[] = ['bedside'], TV: Platform[] = ['tv'];
/** A detail from the hospital system whose code Moments already uses. */
const his = (id: string, en: string, ar: string, code: string, on: Platform[] = BOTH): CareMeDetail => {
  const p = HIS_PARAMS.find((x) => x.key === code)!;
  return { id, en, ar, code, source: 'his', hl7: p.hl7, from: p.from, on };
};
const hl7 = (id: string, en: string, ar: string, code: string, at: string, from: string, on: Platform[] = BOTH): CareMeDetail =>
  ({ id, en, ar, code, source: 'his', hl7: at, from, on });
const nurse = (id: string, en: string, ar: string, code: string, on: Platform[] = BOTH): CareMeDetail => ({ id, en, ar, code, source: 'nurse', on });
const patient = (id: string, en: string, ar: string, code: string): CareMeDetail => ({ id, en, ar, code, source: 'patient', on: BED });
const careinn = (id: string, en: string, ar: string, code: string, from: string): CareMeDetail => ({ id, en, ar, code, source: 'careinn', from, on: TV });

export const CAREME: CareMeCategory[] = [
  { id: 'about', en: 'About me', ar: 'عني', details: [
    his('name', 'Name', 'الاسم', 'patientName'),
    hl7('mrn', 'Patient ID (MRN)', 'رقم الملف', 'mrn', 'PID-2 / PID-3', 'pid_mrn'),
    his('age', 'Age', 'العمر', 'age'),
    hl7('dob', 'Date of birth', 'تاريخ الميلاد', 'dateOfBirth', 'PID-7', 'pid_date_time_of_birth.time'),
    his('gender', 'Gender', 'الجنس', 'gender'),
    hl7('insurance', 'Insurance', 'التأمين', 'insurance', 'IN1', 'insurance'),
    his('room', 'Room', 'الغرفة', 'room', BED),
    his('admitted', 'Admission date', 'تاريخ الدخول', 'admitDate', TV),
    hl7('contact', 'Emergency contact', 'جهة الاتصال في الطوارئ', 'emergencyContact', 'NK1', 'next_kin'),
  ] },
  { id: 'team', en: 'My care team', ar: 'فريق رعايتي', details: [
    his('doctor', 'Doctor', 'الطبيب', 'doctorName'),
    his('nurse', 'Nurse', 'الممرض', 'nurseName'),
  ] },
  { id: 'details', en: 'Care details', ar: 'تفاصيل الرعاية', details: [
    nurse('diet', 'Diet', 'النظام الغذائي', 'diet'),
    nurse('fall', 'Fall risk', 'خطر السقوط', 'fallRisk'),
    nurse('alerts', 'Safety alerts', 'تنبيهات السلامة', 'safetyAlerts'),
    hl7('allergies', 'Allergies', 'الحساسية', 'allergies', 'AL1', 'patient_allergy_N'),
  ] },
  { id: 'plan', en: 'My care plan', ar: 'خطة رعايتي', details: [
    his('admitted', 'Admission date', 'تاريخ الدخول', 'admitDate'),
    nurse('steps', 'Steps', 'الخطوات', 'carePlan'),
    careinn('sample', 'A sample to look at, until a plan is set', 'مثال إلى أن تُحدَّد الخطة', 'carePlanSample', 'Fixed on CareTV'),
  ] },
  { id: 'preferences', en: 'Person-centered care', ar: 'الرعاية المتمحورة حول المريض', details: [
    patient('goal', "Today's goal", 'هدف اليوم', 'careGoal'),
    patient('choices', 'Preferences', 'التفضيلات', 'preferences'),
    patient('partner', 'Care partner', 'مرافق الرعاية', 'carePartner'),
    patient('questions', 'Questions for the team', 'أسئلة للفريق', 'questions'),
  ] },
  { id: 'vitals', en: 'Vital signs', ar: 'العلامات الحيوية', details: [
    nurse('bp', 'Blood pressure', 'ضغط الدم', 'bloodPressure'),
    nurse('hr', 'Heart rate', 'نبض القلب', 'heartRate'),
    nurse('temp', 'Temperature', 'الحرارة', 'temperature'),
    nurse('spo2', 'Oxygen saturation', 'تشبع الأكسجين', 'oxygen'),
    nurse('resp', 'Respiration', 'التنفس', 'respiration'),
    nurse('pain', 'Pain', 'الألم', 'painScore'),
  ] },
  { id: 'tests', en: 'Tests and procedures', ar: 'الفحوصات والإجراءات', details: [
    nurse('labs', 'Lab results', 'نتائج المختبر', 'labResults', BED),
    nurse('imaging', 'Imaging', 'الأشعة', 'imagingResults', BED),
    nurse('procedures', 'Procedures', 'الإجراءات', 'procedures', BED),
  ] },
  { id: 'discharge', en: 'Discharge plan', ar: 'خطة الخروج', details: [
    his('date', 'Expected discharge date', 'تاريخ الخروج المتوقع', 'dischargeDate'),
    nurse('steps', 'Steps', 'الخطوات', 'dischargePlan'),
    careinn('sample', 'A sample to look at, until a plan is set', 'مثال إلى أن تُحدَّد الخطة', 'dischargePlanSample', 'Fixed on CareTV'),
    careinn('homeCare', 'Home care note', 'ملاحظة الرعاية المنزلية', 'homeCare', 'Fixed text on CareTV'),
  ] },
  { id: 'room', en: 'My room', ar: 'غرفتي', details: [
    his('number', 'Room and bed', 'الغرفة والسرير', 'room', TV),
    hl7('floor', 'Floor', 'الطابق', 'floor', 'PV1-3.8', 'pv_assigned_patient_location.floor', TV),
    careinn('type', 'Room photo, type and what it includes', 'صورة الغرفة ونوعها ومحتوياتها', 'roomType', 'Fixed on CareTV'),
    careinn('visiting', 'Visiting hours', 'مواعيد الزيارة', 'visitingHours', 'Fixed on CareTV'),
    careinn('meals', 'Meal times', 'مواعيد الوجبات', 'mealTimes', 'Fixed on CareTV'),
  ] },
];

/** The screens a category is on: any that has one of its details. */
export const categoryOn = (c: CareMeCategory): Platform[] => (['bedside', 'tv'] as Platform[]).filter((p) => c.details.some((d) => d.on.includes(p)));
