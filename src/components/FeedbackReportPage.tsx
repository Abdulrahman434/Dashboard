import { useState, useEffect, useMemo, useRef } from 'react';
import { toast } from 'sonner@2.0.3';
import { answeredSurveys, SENT_FROM, sentFrom, useFeedback, type FeedbackEntry } from '../services/patientFeedback';
import { loadOptions } from './feedback/feedbackOptions';
import { answerOptions, loadSurveys } from './feedback/surveys';
import { downloadCsv, localDateStamp, localDateTime, slugForFile } from '../utils/exportFiles';
import { BarChart3, BedDouble, Smile, Users, Download, Star, ChevronDown, PieChart as PieChartIcon, FileText, Table2, Loader2 } from 'lucide-react';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

// Custom Tooltip Component
const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white border border-gray-300 rounded-lg shadow-lg p-3">
        <p className="text-[12px] font-semibold text-[#16274D] font-['Poppins',sans-serif] mb-1">{label}</p>
        {payload.map((entry: any, index: number) => (
          <p key={index} className="text-[11px] font-['Poppins',sans-serif]" style={{ color: entry.color }}>
            {entry.name}: <span className="font-semibold">{entry.value}</span>
          </p>
        ))}
      </div>
    );
  }
  return null;
};

interface SurveyResponse {
  surveyId: string;
  answers: { question: string; n: number; of: number; score: number; text: string }[];
  rating: number;
  completedAt: number;
  place: string;
  sentFrom: string;
}
const toResponse = (r: FeedbackEntry): SurveyResponse => ({
  surveyId: r.optionId, rating: r.score, completedAt: r.createdAt, place: r.place, sentFrom: sentFrom(r),
  answers: r.answers.map((a) => ({ question: a.questionEn, n: a.n, of: a.of, score: a.score, text: a.textEn })),
});
const DAY = 86400000;
const mean = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);
const localDay = (t: number) => localDateStamp(new Date(t));

/** The change since the period before, only when there was one to compare with. */
const Change = ({ now, before, unit = '' }: { now: number; before: number | null; unit?: string }) => {
  if (before === null) return null;
  const d = Math.round((now - before) * 10) / 10;
  const tone = d > 0 ? 'text-green-600 bg-green-50' : d < 0 ? 'text-red-600 bg-red-50' : 'text-gray-500 bg-gray-100';
  return <div className={`text-[12px] font-medium px-2 py-1 rounded font-['Poppins',sans-serif] ${tone}`} title="Compared with the period before">{d > 0 ? '+' : ''}{d}{unit}</div>;
};

export default function FeedbackReportPage() {
  const { rows, status, error } = useFeedback();
  const responses = useMemo(() => rows.filter((r) => r.kind === 'survey').map(toResponse), [rows]);
  const surveys = useMemo(() => {
    const options = loadOptions() ?? [];
    return answeredSurveys(rows).map((x) => ({ id: x.id, nameEn: x.name, status: options.length === 0 || options.some((o) => o.id === x.id && o.status === 'Active') ? 'Active' : 'Inactive' }));
  }, [rows]);
  const [selectedSurveyId, setSelectedSurveyId] = useState<string>('all');
  const [dateRange, setDateRange] = useState<'7' | '30' | '90'>('30');
  const [showSurveyDropdown, setShowSurveyDropdown] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [exporting, setExporting] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const reportRef = useRef<HTMLDivElement>(null);

  // Close the export menu on outside click / Escape
  useEffect(() => {
    if (!showExportMenu) return;
    const onDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) setShowExportMenu(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowExportMenu(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [showExportMenu]);

  // The chosen survey in the chosen days, and in the same number of days before them
  const days = parseInt(dateRange);
  const inPeriod = (from: number, to: number) => responses.filter((r) =>
    (selectedSurveyId === 'all' || r.surveyId === selectedSurveyId) && r.completedAt > Date.now() - from * DAY && r.completedAt <= Date.now() - to * DAY);
  const filteredResponses = inPeriod(days, 0);
  const earlier = inPeriod(days * 2, days);

  // Calculate metrics
  const totalResponses = filteredResponses.length;
  const averageScore = mean(filteredResponses.map((r) => r.rating));
  const satisfiedOf = (l: SurveyResponse[]) => (l.length ? (l.filter((r) => r.rating >= 4).length / l.length) * 100 : 0);
  const bedsOf = (l: SurveyResponse[]) => new Set(l.map((r) => r.place)).size;
  const before = <T,>(v: T) => (earlier.length ? v : null);

  // Get selected survey
  const selectedSurvey = selectedSurveyId === 'all' 
    ? null 
    : surveys.find(s => s.id === selectedSurveyId);

  // The questions of the chosen survey as patients answered them, with every answer they could give
  const questionAnalytics = useMemo(() => {
    if (!selectedSurvey) return [];
    const known = loadSurveys().flatMap((x) => x.questions);
    const map = new Map<string, SurveyResponse['answers']>();
    filteredResponses.forEach((r) => r.answers.forEach((a) => map.set(a.question, [...(map.get(a.question) ?? []), a])));
    return [...map].map(([question, answers]) => {
      const q = known.find((k) => k.questionEn.trim() === question);
      const words = q ? answerOptions(q).en.filter((w) => w.trim()) : [];
      const of = Math.max(...answers.map((a) => a.of));
      return {
        question, average: mean(answers.map((a) => a.score)), totalAnswers: answers.length,
        distribution: Array.from({ length: of }, (_, i) => ({
          rating: i + 1, label: answers.find((a) => a.n === i + 1 && a.of === of)?.text || (words.length === of ? words[i] : `${i + 1}`),
          count: answers.filter((a) => a.n === i + 1 && a.of === of).length,
        })),
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [responses, selectedSurveyId, dateRange]);

  // Response trend over the chosen days
  const trendData = Array.from({ length: days }, (_, i) => {
    const t = Date.now() - (days - 1 - i) * DAY, day = filteredResponses.filter((r) => localDay(r.completedAt) === localDay(t));
    return { date: `${new Date(t).getMonth() + 1}/${new Date(t).getDate()}`, responses: day.length, avgScore: day.length ? Math.round(mean(day.map((r) => r.rating)) * 10) / 10 : null };
  });

  // Where the answers were given
  const sourceData = Object.values(SENT_FROM).map(name => ({ name, value: filteredResponses.filter(r => r.sentFrom === name).length })).filter(d => d.value > 0);

  const COLORS = ['#4EBEE3', '#16274D', '#9CA3AF'];

  // Score distribution for all responses
  const scoreDistribution = [1, 2, 3, 4, 5].map(score => ({
    score: `${score} Star${score > 1 ? 's' : ''}`,
    count: filteredResponses.filter(r => Math.round(r.rating) === score).length
  }));

  // ---- Export ----
  const surveyLabel = selectedSurvey?.nameEn || 'All Surveys';
  const rangeStart = new Date();
  rangeStart.setDate(rangeStart.getDate() - parseInt(dateRange));
  const rangeLabel = `Last ${dateRange} days (${localDateStamp(rangeStart)} to ${localDateStamp()})`;
  const exportBaseName = () =>
    `survey-report_${slugForFile(surveyLabel)}_last-${dateRange}-days_${localDateStamp()}`;

  /** CSV of the aggregated numbers behind the report, for the current filters. */
  const handleExportCsv = () => {
    const pct = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 1000) / 10 : 0);
    const rows: (string | number | null)[][] = [
      ['Section', 'Question / Group', 'Option / Metric', 'Count', 'Percentage (%)', 'Average score'],
      ['Report info', 'Report', 'Survey Report', null, null, null],
      ['Report info', 'Filter: Survey', surveyLabel, null, null, null],
      ['Report info', 'Filter: Date range', rangeLabel, null, null, null],
      ['Report info', 'Generated at', localDateTime(new Date()), null, null, null],
      ['Summary', 'All questions', 'Total responses', totalResponses, null, null],
      ['Summary', 'All questions', 'Average score (1-5)', null, null, Math.round(averageScore * 100) / 100],
    ];
    scoreDistribution.forEach(d => rows.push(['Overall score distribution', 'Average score per response (rounded)', d.score, d.count, pct(d.count, totalResponses), null]));
    sourceData.forEach(d => rows.push(['Responses by screen', 'Sent from', d.name, d.value, pct(d.value, totalResponses), null]));
    questionAnalytics.forEach(qa => {
      qa.distribution.forEach(d => rows.push([
        'Question analytics', qa.question, d.label, d.count, pct(d.count, qa.totalAnswers), null
      ]));
      rows.push(['Question analytics', qa.question, 'Total answers / average', qa.totalAnswers, null, Math.round(qa.average * 100) / 100]);
    });
    trendData.forEach(d => rows.push(['Response trend', d.date, 'Responses / average score', d.responses, null, d.avgScore]));

    downloadCsv(`${exportBaseName()}.csv`, rows);
    setShowExportMenu(false);
    toast.success('Report data exported (CSV)', { description: `${surveyLabel} · ${rangeLabel}`, duration: 3000 });
  };

  /** PDF of the report as shown (A4, multi-page), via html2canvas + jsPDF. */
  const handleExportPdf = async () => {
    const element = reportRef.current;
    if (!element) return;
    setShowExportMenu(false);
    setExporting(true);
    const loadingId = toast.loading('Generating PDF...');
    try {
      await new Promise(r => setTimeout(r, 100));
      // Fetched here: half a megabyte that only a PDF export needs.
      const [{ default: html2canvas }, { default: jsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
      const canvas = await html2canvas(element, {
        scale: 2,
        useCORS: true,
        logging: false,
        backgroundColor: '#f8f9fb',
        onclone: (clonedDoc) => {
          clonedDoc.querySelectorAll<HTMLElement>('[data-export-only]').forEach(el => { el.style.display = 'block'; });
          // html2canvas cannot parse oklab/oklch colors: replace with rgb fallbacks
          clonedDoc.querySelectorAll('*').forEach((el) => {
            const h = el as HTMLElement;
            try {
              const cs = clonedDoc.defaultView?.getComputedStyle(el);
              if (!cs) return;
              if (/okl(ab|ch)/.test(cs.backgroundColor)) h.style.backgroundColor = 'rgb(255, 255, 255)';
              if (/okl(ab|ch)/.test(cs.color)) h.style.color = 'rgb(22, 39, 77)';
              if (/okl(ab|ch)/.test(cs.borderColor)) h.style.borderColor = 'rgb(226, 232, 240)';
            } catch { /* ignore */ }
          });
        }
      });

      const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });
      const pageW = pdf.internal.pageSize.getWidth();
      const pageH = pdf.internal.pageSize.getHeight();
      const margin = 12;
      const imgW = pageW - margin * 2;
      const usableH = pageH - margin * 2;
      const pxPerMm = canvas.width / imgW;
      const sliceHpx = Math.floor(usableH * pxPerMm);

      let y = 0;
      let page = 0;
      while (y < canvas.height) {
        const h = Math.min(sliceHpx, canvas.height - y);
        const slice = document.createElement('canvas');
        slice.width = canvas.width;
        slice.height = h;
        const ctx = slice.getContext('2d')!;
        ctx.fillStyle = '#f8f9fb';
        ctx.fillRect(0, 0, slice.width, slice.height);
        ctx.drawImage(canvas, 0, y, canvas.width, h, 0, 0, canvas.width, h);
        if (page > 0) pdf.addPage();
        pdf.addImage(slice.toDataURL('image/jpeg', 0.92), 'JPEG', margin, margin, imgW, h / pxPerMm);
        y += h;
        page++;
      }

      pdf.save(`${exportBaseName()}.pdf`);
      toast.success('Report exported (PDF)', { id: loadingId, description: `${surveyLabel} · ${rangeLabel}`, duration: 3000 });
    } catch (err) {
      console.error('PDF export error:', err);
      toast.error('Failed to generate PDF', { id: loadingId, duration: 5000 });
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8f9fb] p-8">
      <div>
        {/* Page Header */}
        <div className="mb-8 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-[#4EBEE3]/10 rounded-lg flex items-center justify-center">
              <PieChartIcon size={20} className="text-[#4EBEE3]" strokeWidth={2} />
            </div>
            <div>
              <h1 className="text-[24px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">
                Survey Report
              </h1>
              <p className="text-[14px] text-[#6B7280] font-['Poppins',sans-serif]">
                {error ?? (status === 'connecting' ? 'Loading…' : 'What patients answered on their screens')}
              </p>
            </div>
          </div>

          {/* Filters and Export - Moved to Header */}
          <div className="flex items-center gap-3">
            {/* Survey Selector */}
            <div className="relative">
              <button
                onClick={() => {
                  setShowSurveyDropdown(!showSurveyDropdown);
                }}
                className="flex items-center gap-2 px-4 py-2.5 bg-white hover:bg-gray-50 rounded-lg transition-colors border-2 border-gray-200"
              >
                <span className="text-[14px] text-[#16274D] font-medium font-['Poppins',sans-serif]">
                  {selectedSurveyId === 'all' 
                    ? 'All Surveys' 
                    : surveys.find(s => s.id === selectedSurveyId)?.nameEn || 'Select Survey'}
                </span>
                <ChevronDown size={16} className="text-gray-600" strokeWidth={2} />
              </button>

              {showSurveyDropdown && (
                <div className="absolute top-full mt-2 left-0 bg-white border-2 border-gray-200 rounded-lg shadow-lg z-10 min-w-[250px] max-h-[300px] overflow-y-auto">
                  <button
                    onClick={() => {
                      setSelectedSurveyId('all');
                      setShowSurveyDropdown(false);
                    }}
                    className={`w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors border-b border-gray-100 ${
                      selectedSurveyId === 'all' ? 'bg-[#4EBEE3]/10' : ''
                    }`}
                  >
                    <div className="text-[14px] font-medium text-[#16274D] font-['Poppins',sans-serif]">
                      All Surveys
                    </div>
                    <div className="text-[12px] text-gray-500 font-['Poppins',sans-serif]">
                      Combined analytics from all surveys
                    </div>
                  </button>
                  {surveys.map((survey) => (
                    <button
                      key={survey.id}
                      onClick={() => {
                        setSelectedSurveyId(survey.id);
                        setShowSurveyDropdown(false);
                      }}
                      className={`w-full text-left px-4 py-3 hover:bg-gray-50 transition-colors border-b border-gray-100 last:border-b-0 ${
                        selectedSurveyId === survey.id ? 'bg-[#4EBEE3]/10' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="text-[14px] font-medium text-[#16274D] font-['Poppins',sans-serif]">
                          {survey.nameEn}
                        </div>
                        <span className={`text-[11px] px-2 py-0.5 rounded-full font-medium font-['Poppins',sans-serif] ${
                          survey.status === 'Active'
                            ? 'bg-green-100 text-green-700'
                            : 'bg-gray-100 text-gray-600'
                        }`}>
                          {survey.status}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Date Range Selector */}
            <select
              value={dateRange}
              onChange={(e) => setDateRange(e.target.value as any)}
              className="px-4 py-2.5 pr-10 border-2 border-gray-200 rounded-lg font-['Poppins',sans-serif] text-[14px] text-[#16274D] focus:outline-none focus:border-[#4EBEE3] transition-colors bg-white appearance-none cursor-pointer"
              style={{
                backgroundImage: `url("data:image/svg+xml,%3Csvg width='12' height='8' viewBox='0 0 12 8' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M1 1.5L6 6.5L11 1.5' stroke='%23666' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`,
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'right 12px center',
                backgroundSize: '12px'
              }}
            >
              <option value="7">Last 7 Days</option>
              <option value="30">Last 30 Days</option>
              <option value="90">Last 90 Days</option>
            </select>

            {/* Export Menu */}
            <div className="relative" ref={exportMenuRef}>
              <button
                onClick={() => { setShowExportMenu(!showExportMenu); setShowSurveyDropdown(false); }}
                disabled={exporting || surveys.length === 0}
                className="flex items-center gap-2 px-5 py-2.5 bg-[#4EBEE3] hover:bg-[#3DA5CA] disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg transition-colors font-['Poppins',sans-serif] text-[14px] font-medium shadow-sm"
              >
                {exporting ? <Loader2 size={16} className="animate-spin" strokeWidth={2} /> : <Download size={16} strokeWidth={2} />}
                Export
                <ChevronDown size={16} strokeWidth={2} />
              </button>

              {showExportMenu && (
                <div className="absolute top-full right-0 mt-2 w-[320px] bg-white border-2 border-gray-200 rounded-lg shadow-lg z-20 overflow-hidden">
                  <div className="px-4 py-3 bg-gray-50 border-b border-gray-100">
                    <div className="text-[12px] text-gray-500 font-['Poppins',sans-serif]">Exports use the current filters</div>
                    <div className="text-[13px] font-medium text-[#16274D] font-['Poppins',sans-serif]">{surveyLabel} · Last {dateRange} days</div>
                  </div>
                  <button
                    onClick={handleExportPdf}
                    className="w-full flex items-start gap-3 text-left px-4 py-3 hover:bg-gray-50 transition-colors border-b border-gray-100"
                  >
                    <FileText size={18} className="text-[#4EBEE3] mt-0.5 shrink-0" strokeWidth={2} />
                    <div>
                      <div className="text-[14px] font-medium text-[#16274D] font-['Poppins',sans-serif]">PDF report</div>
                      <div className="text-[12px] text-gray-500 font-['Poppins',sans-serif]">The report as shown, with charts, for sharing or printing</div>
                    </div>
                  </button>
                  <button
                    onClick={handleExportCsv}
                    className="w-full flex items-start gap-3 text-left px-4 py-3 hover:bg-gray-50 transition-colors"
                  >
                    <Table2 size={18} className="text-[#4EBEE3] mt-0.5 shrink-0" strokeWidth={2} />
                    <div>
                      <div className="text-[14px] font-medium text-[#16274D] font-['Poppins',sans-serif]">CSV data</div>
                      <div className="text-[12px] text-gray-500 font-['Poppins',sans-serif]">Aggregated numbers (counts, percentages) for Excel</div>
                    </div>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Exported area (PDF) */}
        <div ref={reportRef} className={surveys.length === 0 ? 'hidden' : 'bg-[#f8f9fb]'}>
        {/* Report header: only rendered in the PDF */}
        <div data-export-only style={{ display: 'none' }} className="mb-6 pb-4 border-b-2 border-[#4EBEE3]">
          <h1 className="text-[26px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">Survey Report</h1>
          <p className="text-[14px] text-[#16274D] font-['Poppins',sans-serif] mt-1">Survey: {surveyLabel}</p>
          <p className="text-[13px] text-[#6B7280] font-['Poppins',sans-serif]">Date range: {rangeLabel}</p>
          <p className="text-[13px] text-[#6B7280] font-['Poppins',sans-serif]">Generated: {localDateTime(new Date())}</p>
        </div>

        {/* Key Metrics */}
        <div className="grid grid-cols-4 gap-6 mb-6">
          <div className="bg-white rounded-xl border border-[#4EBEE3]/30 shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="w-10 h-10 bg-[#4EBEE3]/10 rounded-lg flex items-center justify-center">
                <Users size={20} className="text-[#4EBEE3]" strokeWidth={2} />
              </div>
              <Change now={totalResponses} before={before(earlier.length)} />
            </div>
            <div className="text-[32px] font-['Poppins',sans-serif] text-[#0f1729] mb-1">
              {totalResponses}
            </div>
            <div className="text-[14px] text-[#0f1729]/60 font-['Poppins',sans-serif]">
              Total Responses
            </div>
          </div>

          <div className="bg-white rounded-xl border-2 border-gray-200 p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="w-10 h-10 bg-[#4EBEE3]/10 rounded-lg flex items-center justify-center">
                <Star size={20} className="text-[#4EBEE3]" strokeWidth={2} />
              </div>
              <Change now={averageScore} before={before(mean(earlier.map((r) => r.rating)))} />
            </div>
            <div className="text-[32px] font-['Poppins',sans-serif] text-[#0f1729] mb-1">
              {totalResponses ? averageScore.toFixed(1) : '-'}
            </div>
            <div className="text-[14px] text-[#0f1729]/60 font-['Poppins',sans-serif]">
              Average Score
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#4EBEE3]/30 shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="w-10 h-10 bg-[#4EBEE3]/10 rounded-lg flex items-center justify-center">
                <Smile size={20} className="text-[#4EBEE3]" strokeWidth={2} />
              </div>
              <Change now={satisfiedOf(filteredResponses)} before={before(satisfiedOf(earlier))} unit="%" />
            </div>
            <div className="text-[32px] font-['Poppins',sans-serif] text-[#0f1729] mb-1">
              {totalResponses ? `${Math.round(satisfiedOf(filteredResponses))}%` : '-'}
            </div>
            <div className="text-[14px] text-[#0f1729]/60 font-['Poppins',sans-serif]">
              Satisfied (4 or 5 of 5)
            </div>
          </div>

          <div className="bg-white rounded-xl border border-[#4EBEE3]/30 shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="w-10 h-10 bg-[#4EBEE3]/10 rounded-lg flex items-center justify-center">
                <BedDouble size={20} className="text-[#4EBEE3]" strokeWidth={2} />
              </div>
              <Change now={bedsOf(filteredResponses)} before={before(bedsOf(earlier))} />
            </div>
            <div className="text-[32px] font-['Poppins',sans-serif] text-[#0f1729] mb-1">
              {bedsOf(filteredResponses)}
            </div>
            <div className="text-[14px] text-[#0f1729]/60 font-['Poppins',sans-serif]">
              Beds That Answered
            </div>
          </div>
        </div>

        {/* Charts Row 1 */}
        <div className="grid grid-cols-2 gap-6 mb-6">
          {/* Response Trend */}
          <div className="bg-white rounded-xl border border-[#4EBEE3]/30 shadow-sm p-6">
            <h3 className="text-[17px] font-semibold text-[#16274D] font-['Poppins',sans-serif] mb-6">
              Response Trend (Last {days} Days)
            </h3>
            <div className="h-[300px] min-h-[300px]">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={300}>
              <LineChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" strokeOpacity={0.5} vertical={false} />
                <XAxis 
                  dataKey="date" 
                  tick={{ fontSize: 11, fill: '#16274D', fontFamily: 'Poppins, sans-serif' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                />
                <YAxis 
                  tick={{ fontSize: 11, fill: '#16274D', fontFamily: 'Poppins, sans-serif' }}
                  axisLine={{ stroke: '#CBD5E1' }}
                />
                <Tooltip content={<CustomTooltip />} cursor={false} />
                <Legend 
                  wrapperStyle={{ fontFamily: 'Poppins, sans-serif', fontSize: '12px' }}
                />
                <Line 
                  type="monotone" 
                  dataKey="responses" 
                  stroke="#4EBEE3" 
                  strokeWidth={3}
                  dot={{ fill: '#4EBEE3', r: 4 }}
                  name="Responses"
                  isAnimationActive={true}
                  animationBegin={0}
                  animationDuration={1500}
                  animationEasing="ease-in-out"
                />
                <Line 
                  type="monotone" 
                  dataKey="avgScore" 
                  stroke="#16274D" 
                  strokeWidth={3}
                  dot={{ fill: '#16274D', r: 4 }}
                  name="Avg Score"
                  connectNulls
                  isAnimationActive={true}
                  animationBegin={200}
                  animationDuration={1500}
                  animationEasing="ease-in-out"
                />
              </LineChart>
            </ResponsiveContainer>
            </div>
          </div>

          {/* Where the answers were given */}
          <div className="bg-white rounded-xl border border-[#4EBEE3]/30 shadow-sm p-6">
            <h3 className="text-[17px] font-semibold text-[#16274D] font-['Poppins',sans-serif] mb-6">
              Responses by Screen
            </h3>
            <div className="h-[300px] min-h-[300px]">
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={300}>
              <PieChart>
                <Pie
                  data={sourceData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={(entry) => `${entry.name}: ${entry.value}`}
                  outerRadius={100}
                  fill="#8884d8"
                  dataKey="value"
                  isAnimationActive={true}
                  animationBegin={0}
                  animationDuration={1000}
                  animationEasing="ease-out"
                >
                  {sourceData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip content={<CustomTooltip />} cursor={false} />
              </PieChart>
            </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Score Distribution */}
        <div className="bg-white rounded-xl border border-[#4EBEE3]/30 shadow-sm p-6 mb-6">
          <h3 className="text-[17px] font-semibold text-[#16274D] font-['Poppins',sans-serif] mb-6">
            Overall Score Distribution
          </h3>
          <div className="h-[300px] min-h-[300px]">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={300}>
            <BarChart 
              data={scoreDistribution}
              margin={{ top: 10, right: 10, left: -20, bottom: 0 }}
              barCategoryGap="20%"
            >
              <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" strokeOpacity={0.5} vertical={false} />
              <XAxis 
                dataKey="score" 
                tick={{ fontSize: 11, fill: '#16274D', fontFamily: 'Poppins, sans-serif' }}
                axisLine={{ stroke: '#CBD5E1' }}
              />
              <YAxis 
                tick={{ fontSize: 11, fill: '#16274D', fontFamily: 'Poppins, sans-serif' }}
                axisLine={{ stroke: '#CBD5E1' }}
              />
              <Tooltip content={<CustomTooltip />} cursor={false} />
              <Bar 
                dataKey="count" 
                fill="#4EBEE3" 
                radius={[8, 8, 0, 0]} 
                maxBarSize={60}
                isAnimationActive={true}
                animationBegin={0}
                animationDuration={1200}
                animationEasing="ease-out"
                onMouseEnter={(data, index, e) => {
                  const bar = e.target;
                  bar.setAttribute('fill', '#3DA5CA');
                }}
                onMouseLeave={(data, index, e) => {
                  const bar = e.target;
                  bar.setAttribute('fill', '#4EBEE3');
                }}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
        </div>

        {/* Question-Level Analytics (only when a specific survey is selected) */}
        {selectedSurvey && questionAnalytics.length > 0 && (
          <div className="bg-white rounded-xl border border-[#4EBEE3]/30 shadow-sm p-6">
            <h3 className="text-[17px] font-semibold text-[#16274D] font-['Poppins',sans-serif] mb-6">
              Question-Level Analytics: {selectedSurvey.nameEn}
            </h3>
            
            <div className="space-y-6">
              {questionAnalytics.map((qa, index) => (
                <div key={qa.question} className="border-b border-gray-200 pb-6 last:border-b-0 last:pb-0">
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-2">
                        <span className="w-8 h-8 bg-[#4EBEE3]/10 text-[#4EBEE3] rounded-lg flex items-center justify-center text-[14px] font-medium font-['Poppins',sans-serif]">
                          {index + 1}
                        </span>
                        <h4 className="text-[16px] font-medium text-[#0f1729] font-['Poppins',sans-serif]">
                          {qa.question}
                        </h4>
                      </div>
                      <p className="text-[13px] text-gray-500 font-['Poppins',sans-serif] ml-11">
                        {qa.totalAnswers} responses
                      </p>
                    </div>
                    <div className="text-right ml-4">
                      <div className="text-[28px] font-['Poppins',sans-serif] text-[#0f1729]">
                        {qa.average.toFixed(1)}
                      </div>
                      <div className="text-[13px] text-gray-500 font-['Poppins',sans-serif]">
                        Average Score
                      </div>
                    </div>
                  </div>
                  
                  {/* Answer Distribution */}
                  <div className="ml-11 space-y-2">
                    {qa.distribution.map((dist) => {
                      const percentage = qa.totalAnswers > 0 
                        ? (dist.count / qa.totalAnswers) * 100 
                        : 0;
                      
                      return (
                        <div key={dist.rating} className="flex items-center gap-3">
                          <div className="w-40 text-[13px] text-gray-600 font-['Poppins',sans-serif] flex-shrink-0">
                            {dist.label}
                          </div>
                          <div className="flex-1 h-8 bg-gray-100 rounded-lg overflow-hidden relative">
                            <div 
                              className="h-full bg-[#4EBEE3] transition-all duration-500"
                              style={{ width: `${percentage}%` }}
                            />
                            <div className="absolute inset-0 flex items-center justify-end px-3">
                              <span className="text-[13px] font-medium text-[#16274D] font-['Poppins',sans-serif]">
                                {dist.count} ({percentage.toFixed(1)}%)
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        </div>

        {/* No Data State */}
        {surveys.length === 0 && (
          <div className="bg-white rounded-xl border border-[#4EBEE3]/30 shadow-sm p-12 text-center">
            <div className="w-16 h-16 bg-gray-100 rounded-xl flex items-center justify-center mx-auto mb-4">
              <BarChart3 size={32} className="text-gray-400" strokeWidth={2} />
            </div>
            <h3 className="text-[17px] font-semibold text-[#16274D] font-['Poppins',sans-serif] mb-2">
              {status === 'connecting' ? 'Loading…' : 'No answers yet'}
            </h3>
            <p className="text-[14px] text-gray-500 font-['Poppins',sans-serif]">
              The report fills as soon as a patient answers a survey on a screen.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}