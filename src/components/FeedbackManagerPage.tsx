import { useState, useEffect, useRef } from 'react';
import { ListChecks, Plus, Search, Edit2, Trash2, Eye, GripVertical, X, ArrowUpDown } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import InlineEditCell from './InlineEditCell';
import PillTabs from './PillTabs';
import InfoTip from './feedback/InfoTip';
import { LangSwitch, PatientSurveyFlow, ScaledScreen, TerminalFrame, type PatientSurvey } from './feedback/PatientScreens';
import FeedbackOptionsTab from './feedback/FeedbackOptionsTab';
import { FeedbackOption, loadOptions, saveOptions, surveyShowsWelcome } from './feedback/feedbackOptions';

interface Question {
  id: string;
  questionEn: string;
  questionAr: string;
  answerType: 'satisfaction' | 'quality' | 'agreement' | 'frequency' | 'emoji' | 'custom';
  customOptions?: {
    option1En: string;
    option1Ar: string;
    option2En: string;
    option2Ar: string;
    option3En: string;
    option3Ar: string;
    option4En: string;
    option4Ar: string;
    option5En: string;
    option5Ar: string;
  };
}

interface Survey {
  id: string;
  nameEn: string;
  nameAr: string;
  status: 'Active' | 'Inactive';
  welcomeTitleEn: string;
  welcomeTitleAr: string;
  welcomeMessageEn: string;
  welcomeMessageAr: string;
  welcomeImage?: string;
  /** off = the survey opens straight on question 1. Unset (older data): on when a welcome title exists. */
  showWelcome?: boolean;
  questions: Question[];
  thankYouTitleEn: string;
  thankYouTitleAr: string;
  thankYouMessageEn: string;
  thankYouMessageAr: string;
  thankYouImage?: string;
  createdAt: string;
}

// Pre-built answer scale templates
const ANSWER_SCALE_TEMPLATES = {
  satisfaction: {
    label: 'Satisfaction Scale',
    options: {
      en: ['Extremely Dissatisfied', 'Dissatisfied', 'Neutral', 'Satisfied', 'Extremely Satisfied'],
      ar: ['غير راضٍ تماماً', 'غير راضٍ', 'محايد', 'راضٍ', 'راضٍ تماماً']
    }
  },
  quality: {
    label: 'Quality Scale',
    options: {
      en: ['Very Poor', 'Poor', 'Average', 'Good', 'Excellent'],
      ar: ['سيء جداً', 'سيء', 'متوسط', 'جيد', 'ممتاز']
    }
  },
  agreement: {
    label: 'Agreement Scale',
    options: {
      en: ['Strongly Disagree', 'Disagree', 'Neutral', 'Agree', 'Strongly Agree'],
      ar: ['أعارض بشدة', 'أعارض', 'محايد', 'أوافق', 'أوافق بشدة']
    }
  },
  frequency: {
    label: 'Frequency Scale',
    options: {
      en: ['Never', 'Rarely', 'Sometimes', 'Often', 'Always'],
      ar: ['أبداً', 'نادراً', 'أحياناً', 'غالباً', 'دائماً']
    }
  },
  emoji: {
    label: 'Emoji Scale',
    options: {
      en: ['😞', '🙁', '😐', '🙂', '😊'],
      ar: ['😞', '🙁', '😐', '🙂', '😊']
    }
  },
  custom: {
    label: 'Custom Scale',
    options: {
      en: ['', '', '', '', ''],
      ar: ['', '', '', '', '']
    }
  }
};

const getInitialSurveys = (): Survey[] => [
  {
    id: '1',
    nameEn: 'Patient Experience Survey',
    nameAr: 'استبيان تجربة المريض',
    status: 'Active',
    welcomeTitleEn: 'Share Your Experience',
    welcomeTitleAr: 'شاركنا تجربتك',
    welcomeMessageEn: 'Your feedback helps us improve the quality of care we provide. This survey will take approximately 3 minutes to complete.',
    welcomeMessageAr: 'ملاحظاتك تساعدنا في تحسين جودة الرعاية التي نقدمها. سيستغرق هذا الاستبيان حوالي 3 دقائق لإكماله.',
    questions: [
      {
        id: '1',
        questionEn: 'How satisfied are you with the overall quality of care you received?',
        questionAr: 'ما مدى رضاك عن جودة الرعاية الشاملة التي تلقيتها؟',
        answerType: 'satisfaction'
      },
      {
        id: '2',
        questionEn: 'How would you rate the responsiveness of our nursing staff?',
        questionAr: 'كيف تقيّم سرعة استجابة طاقم التمريض لدينا؟',
        answerType: 'quality'
      },
      {
        id: '3',
        questionEn: 'The cleanliness of my room was maintained to a high standard.',
        questionAr: 'تم الحفاظ على نظافة غرفتي بمعيار عالٍ.',
        answerType: 'agreement'
      },
      {
        id: '4',
        questionEn: 'How would you rate the quality of food and meals provided?',
        questionAr: 'كيف تقيم جودة الطعام والوجبات المقدمة؟',
        answerType: 'quality'
      },
      {
        id: '5',
        questionEn: 'The medical staff communicated clearly about my treatment and medications.',
        questionAr: 'تواصل الطاقم الطبي بوضوح بشأن علاجي والأدوية.',
        answerType: 'agreement'
      },
      {
        id: '6',
        questionEn: 'How satisfied were you with the pain management during your stay?',
        questionAr: 'ما مدى رضاك عن إدارة الألم أثناء إقامتك؟',
        answerType: 'satisfaction'
      },
      {
        id: '7',
        questionEn: 'Overall, how was your experience with us?',
        questionAr: 'بشكل عام، كيف كانت تجربتك معنا؟',
        answerType: 'emoji'
      }
    ],
    thankYouTitleEn: 'Thank You!',
    thankYouTitleAr: 'شكراً لك!',
    thankYouMessageEn: 'We appreciate you taking the time to share your feedback. Your responses will help us continue to improve our services and patient care.',
    thankYouMessageAr: 'نقدر وقتك في مشاركة ملاحظاتك. ستساعدنا إجاباتك في الاستمرار في تحسين خدماتنا ورعاية المرضى.',
    createdAt: '2025-12-01T10:00:00.000Z'
  }
];

export default function FeedbackManagerPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [surveys, setSurveys] = useState<Survey[]>(() => {
    const saved = localStorage.getItem('feedback-surveys');
    const dataVersion = localStorage.getItem('feedback-surveys-version');
    const currentVersion = '2025-update-illustrations';
    
    // If version is outdated or missing, use fresh data
    if (dataVersion !== currentVersion) {
      localStorage.setItem('feedback-surveys-version', currentVersion);
      return getInitialSurveys();
    }
    
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // If saved data is empty, return initial surveys
        if (parsed.length === 0) {
          return getInitialSurveys();
        }
        return parsed;
      } catch (e) {
        return getInitialSurveys();
      }
    }
    return getInitialSurveys();
  });

  const [activeTab, setActiveTab] = useState<'options' | 'surveys'>('options');

  // Feedback options (what the Feedback button shows). Starts empty: admins set it up.
  const [options, setOptions] = useState<FeedbackOption[]>(() => loadOptions() ?? []);
  // A survey is "in use" while an active feedback option points at it. Its
  // stored status follows that (Feedback Report reads it), never set by hand.
  const surveysInUse = new Set(
    options.filter((o) => o.type === 'survey' && o.status === 'Active' && o.surveyId).map((o) => o.surveyId as string),
  );
  const inUseKey = [...surveysInUse].sort().join(',');
  useEffect(() => {
    setSurveys((prev) => {
      const next = prev.map((sv) => {
        const status: 'Active' | 'Inactive' = surveysInUse.has(sv.id) ? 'Active' : 'Inactive';
        return sv.status === status ? sv : { ...sv, status };
      });
      return next.some((sv, i) => sv !== prev[i]) ? next : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inUseKey, surveys.length]);

  // "Create Survey" from the Add Feedback drawer: after the survey is saved,
  // go back to the drawer with it selected
  const creatingSurveyForFeedback = useRef(false);
  const [reopenFeedbackWithSurveyId, setReopenFeedbackWithSurveyId] = useState<string | null>(null);
  useEffect(() => saveOptions(options), [options]);

  const [showAddModal, setShowAddModal] = useState(false);
  const [editingSurvey, setEditingSurvey] = useState<Survey | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [sortColumn, setSortColumn] = useState<'nameEn' | 'nameAr' | 'questions' | 'status' | 'createdAt' | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');
  const [surveyToDelete, setSurveyToDelete] = useState<string[] | null>(null);
  const [selectedSurveyIds, setSelectedSurveyIds] = useState<string[]>([]);
  const [currentStep, setCurrentStep] = useState(1);
  const [showPreview, setShowPreview] = useState(false);
  const [previewStep, setPreviewStep] = useState(0);

  // Form state
  const [surveyForm, setSurveyForm] = useState({
    nameEn: '',
    nameAr: '',
    status: 'Inactive' as 'Active' | 'Inactive',
    welcomeTitleEn: '',
    welcomeTitleAr: '',
    welcomeMessageEn: '',
    welcomeMessageAr: '',
    welcomeImage: '',
    showWelcome: false,
    questions: [] as Question[],
    thankYouTitleEn: '',
    thankYouTitleAr: '',
    thankYouMessageEn: '',
    thankYouMessageAr: '',
    thankYouImage: ''
  });

  const [draggedQuestion, setDraggedQuestion] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [previewLanguage, setPreviewLanguage] = useState<'en' | 'ar'>('en');
  const [previewAnswers, setPreviewAnswers] = useState<{ [questionIndex: number]: number }>({});
  const [previewComment, setPreviewComment] = useState('');


  // Save to localStorage
  useEffect(() => {
    localStorage.setItem('feedback-surveys', JSON.stringify(surveys));
  }, [surveys]);

  // Reset form
  const resetForm = () => {
    creatingSurveyForFeedback.current = false;
    setSurveyForm({
      nameEn: '',
      nameAr: '',
      status: 'Inactive',
      welcomeTitleEn: '',
      welcomeTitleAr: '',
      welcomeMessageEn: '',
      welcomeMessageAr: '',
      welcomeImage: '',
      showWelcome: false,
      questions: [],
      thankYouTitleEn: '',
      thankYouTitleAr: '',
      thankYouMessageEn: '',
      thankYouMessageAr: '',
      thankYouImage: ''
    });
    setCurrentStep(1);
    setEditingSurvey(null);
  };

  // Handle add survey
  const handleAddSurvey = () => {
    if (!surveyForm.nameEn.trim() || !surveyForm.nameAr.trim()) {
      toast.error('Please fill in survey name in both languages');
      return;
    }

    const newSurvey: Survey = {
      id: Date.now().toString(),
      ...surveyForm,
      createdAt: new Date().toISOString()
    };

    const backToFeedback = creatingSurveyForFeedback.current;
    setSurveys([...surveys, newSurvey]);
    setShowAddModal(false);
    resetForm();
    if (backToFeedback) {
      setActiveTab('options');
      setReopenFeedbackWithSurveyId(newSurvey.id);
    }
    toast.success('Survey Created', {
      description: `${newSurvey.nameEn} has been created successfully`,
    });
  };

  // Handle edit survey
  const handleEditSurvey = () => {
    if (!editingSurvey || !surveyForm.nameEn.trim() || !surveyForm.nameAr.trim()) {
      toast.error('Please fill in survey name in both languages');
      return;
    }

    setSurveys(
      surveys.map((survey) =>
        survey.id === editingSurvey.id
          ? {
              ...survey,
              ...surveyForm
            }
          : survey
      )
    );

    setShowAddModal(false);
    resetForm();
    toast.success('Survey Updated', {
      description: `Survey has been updated successfully`,
    });
  };

  // Handle delete
  const handleDelete = (ids: string[]) => {
    setSurveys(surveys.filter((survey) => !ids.includes(survey.id)));
    // feedback options that point at these surveys go with them
    setOptions(options.filter((o) => !(o.surveyId && ids.includes(o.surveyId))));
    setSelectedSurveyIds((sel) => sel.filter((id) => !ids.includes(id)));
    setShowDeleteConfirm(false);
    setSurveyToDelete(null);
    toast.success(ids.length > 1 ? 'Surveys Deleted' : 'Survey Deleted', {
      description: ids.length > 1 ? `${ids.length} surveys have been deleted` : 'Survey has been deleted successfully',
    });
  };

  // Open the survey preview (used by the Feedback Options tab)
  const previewSurveyById = (surveyId: string) => {
    const survey = surveys.find((sv) => sv.id === surveyId);
    if (!survey) return;
    const { id: _id, createdAt: _c, ...rest } = survey;
    setSurveyForm({
      ...rest,
      welcomeImage: survey.welcomeImage || '',
      thankYouImage: survey.thankYouImage || '',
      showWelcome: surveyShowsWelcome(survey),
    });
    setShowPreview(true);
    setPreviewStep(0);
    setPreviewAnswers({});
  };

  // Handle inline edit
  const handleInlineEdit = (surveyId: string, field: keyof Survey, newValue: any) => {
    setSurveys(surveys.map(survey => 
      survey.id === surveyId ? { ...survey, [field]: newValue } : survey
    ));
    toast.success('Survey Updated', {
      description: 'Changes saved successfully',
    });
  };

  // Open edit modal
  const openEditModal = (survey: Survey) => {
    setEditingSurvey(survey);
    setSurveyForm({
      nameEn: survey.nameEn,
      nameAr: survey.nameAr,
      status: survey.status,
      welcomeTitleEn: survey.welcomeTitleEn,
      welcomeTitleAr: survey.welcomeTitleAr,
      welcomeMessageEn: survey.welcomeMessageEn,
      welcomeMessageAr: survey.welcomeMessageAr,
      welcomeImage: survey.welcomeImage || '',
      questions: survey.questions,
      thankYouTitleEn: survey.thankYouTitleEn,
      thankYouTitleAr: survey.thankYouTitleAr,
      thankYouMessageEn: survey.thankYouMessageEn,
      thankYouMessageAr: survey.thankYouMessageAr,
      thankYouImage: survey.thankYouImage || '',
      showWelcome: surveyShowsWelcome(survey)
    });
    setShowAddModal(true);
  };

  // Add question
  const pendingFocusQuestionId = useRef<string | null>(null);
  const questionFirstInputRefs = useRef<Map<string, HTMLInputElement>>(new Map());

  const addQuestion = () => {
    const newQuestion: Question = {
      id: Date.now().toString(),
      questionEn: '',
      questionAr: '',
      answerType: 'satisfaction'
    };
    pendingFocusQuestionId.current = newQuestion.id;
    setSurveyForm({
      ...surveyForm,
      questions: [...surveyForm.questions, newQuestion]
    });
  };

  // After a question is added: scroll it into view and focus its first field.
  // (Questions are always rendered expanded, so no expand state is needed.)
  useEffect(() => {
    const id = pendingFocusQuestionId.current;
    if (!id) return;
    const input = questionFirstInputRefs.current.get(id);
    if (!input) return;
    pendingFocusQuestionId.current = null;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const card = input.closest('[data-question-id]') ?? input;
    card.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    input.focus({ preventScroll: true });
  }, [surveyForm.questions]);

  // Update question
  const updateQuestion = (index: number, field: string, value: any) => {
    setSurveyForm(prevForm => {
      const updatedQuestions = [...prevForm.questions];
      updatedQuestions[index] = {
        ...updatedQuestions[index],
        [field]: value
      };
      return {
        ...prevForm,
        questions: updatedQuestions
      };
    });
  };

  // Delete question
  const deleteQuestion = (index: number) => {
    const updatedQuestions = surveyForm.questions.filter((_, i) => i !== index);
    setSurveyForm({
      ...surveyForm,
      questions: updatedQuestions
    });
  };

  // Reorder questions - improved drag and drop
  const handleDragStart = (e: React.DragEvent, index: number) => {
    setDraggedQuestion(index);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverIndex(index);
  };

  const handleDragLeave = () => {
    setDragOverIndex(null);
  };

  const handleDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault();
    if (draggedQuestion === null || draggedQuestion === dropIndex) {
      setDraggedQuestion(null);
      setDragOverIndex(null);
      return;
    }

    const updatedQuestions = [...surveyForm.questions];
    const draggedItem = updatedQuestions[draggedQuestion];
    updatedQuestions.splice(draggedQuestion, 1);
    updatedQuestions.splice(dropIndex, 0, draggedItem);

    setSurveyForm({
      ...surveyForm,
      questions: updatedQuestions
    });
    setDraggedQuestion(null);
    setDragOverIndex(null);
  };

  const handleDragEnd = () => {
    setDraggedQuestion(null);
    setDragOverIndex(null);
  };


  // Filter surveys
  const filteredSurveys = surveys.filter(
    (survey) =>
      survey.nameEn.toLowerCase().includes(searchQuery.toLowerCase()) ||
      survey.nameAr.includes(searchQuery)
  );

  // Apply sorting
  const sortedSurveys = [...filteredSurveys].sort((a, b) => {
    if (!sortColumn) return 0;
    
    const multiplier = sortDirection === 'asc' ? 1 : -1;
    
    switch (sortColumn) {
      case 'nameEn':
        return multiplier * a.nameEn.localeCompare(b.nameEn);
      case 'nameAr':
        return multiplier * a.nameAr.localeCompare(b.nameAr);
      case 'questions':
        return multiplier * (a.questions.length - b.questions.length);
      case 'status':
        return multiplier * a.status.localeCompare(b.status);
      case 'createdAt':
        return multiplier * (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
      default:
        return 0;
    }
  });

  // Get answer options for preview
  const getAnswerOptions = (question: Question) => {
    if (question.answerType === 'custom' && question.customOptions) {
      return {
        en: [
          question.customOptions.option1En,
          question.customOptions.option2En,
          question.customOptions.option3En,
          question.customOptions.option4En,
          question.customOptions.option5En
        ],
        ar: [
          question.customOptions.option1Ar,
          question.customOptions.option2Ar,
          question.customOptions.option3Ar,
          question.customOptions.option4Ar,
          question.customOptions.option5Ar
        ]
      };
    }
    return ANSWER_SCALE_TEMPLATES[question.answerType].options;
  };

  // Survey (or the wizard form) as the patient screens need it
  const toPatientSurvey = (sv: typeof surveyForm | Survey): PatientSurvey => ({
    nameEn: sv.nameEn,
    nameAr: sv.nameAr,
    showWelcome: surveyShowsWelcome(sv),
    welcomeTitleEn: sv.welcomeTitleEn,
    welcomeTitleAr: sv.welcomeTitleAr,
    welcomeMessageEn: sv.welcomeMessageEn,
    welcomeMessageAr: sv.welcomeMessageAr,
    questions: sv.questions.map((q) => ({
      en: q.questionEn,
      ar: q.questionAr,
      emoji: q.answerType === 'emoji',
      options: getAnswerOptions(q),
    })),
    thankYouTitleEn: sv.thankYouTitleEn,
    thankYouTitleAr: sv.thankYouTitleAr,
    thankYouMessageEn: sv.thankYouMessageEn,
    thankYouMessageAr: sv.thankYouMessageAr,
  });
  const previewTitle = (previewLanguage === 'ar' ? surveyForm.nameAr || surveyForm.nameEn : surveyForm.nameEn) || 'Survey';

  return (
    <div className="p-8">
      {/* Header */}
      <div className="flex items-start gap-4 mb-6">
        <div className="w-10 h-10 rounded-lg bg-[#4EBEE3]/10 flex items-center justify-center shrink-0">
          <ListChecks size={20} className="text-[#4EBEE3]" strokeWidth={2} />
        </div>
        <div className="flex-1">
          <h1 className="text-[24px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">
            Survey Manager
          </h1>
          <p className="text-[14px] text-[#6B7280] font-['Poppins',sans-serif]">
            Manage patient surveys and the Feedback button on the bedside terminal.
          </p>
        </div>
      </div>

      <PillTabs
        className="mb-5"
        activeTab={activeTab}
        onChange={(t) => setActiveTab(t as 'options' | 'surveys')}
        tabs={[
          { id: 'options', label: 'Feedback Options' },
          { id: 'surveys', label: 'Surveys' },
        ]}
      />

      {activeTab === 'options' && (
        <FeedbackOptionsTab
          // a survey option's name always comes from the survey itself
          options={options.map((o) => {
            const sv = o.type === 'survey' ? surveys.find((x) => x.id === o.surveyId) : undefined;
            return sv ? { ...o, nameEn: sv.nameEn, nameAr: sv.nameAr } : o;
          })}
          setOptions={setOptions}
          surveys={surveys.map((sv) => ({
            id: sv.id,
            nameEn: sv.nameEn,
            nameAr: sv.nameAr,
            patient: toPatientSurvey(sv),
          }))}
          onPreviewSurvey={previewSurveyById}
          onRenameSurvey={(surveyId, field, value) => handleInlineEdit(surveyId, field, value)}
          onCreateSurvey={() => {
            resetForm();
            creatingSurveyForFeedback.current = true;
            setShowAddModal(true);
          }}
          reopenWithSurveyId={reopenFeedbackWithSurveyId}
          onReopenHandled={() => setReopenFeedbackWithSurveyId(null)}
          onEditSurvey={(surveyId) => {
            const sv = surveys.find((x) => x.id === surveyId);
            if (sv) openEditModal(sv);
          }}
        />
      )}

      {activeTab === 'surveys' && (
      <>
      {/* Actions Bar */}
      <div className="flex items-center justify-between gap-4 mb-6">
        <div className="relative flex-1 max-w-md">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
            size={20}
            strokeWidth={2}
          />
          <input
            type="text"
            placeholder="Search surveys..."
            value={searchQuery}
            onChange={(e) => { setSearchQuery(e.target.value); setSelectedSurveyIds([]); }}
            className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-lg text-[14px] font-['Poppins',sans-serif] focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/20 focus:border-[#4EBEE3]"
          />
        </div>

        <div className="flex items-center gap-2">
        {selectedSurveyIds.length > 0 && (
          <button
            onClick={() => {
              setSurveyToDelete(selectedSurveyIds);
              setShowDeleteConfirm(true);
            }}
            className="flex items-center gap-2 px-5 py-2.5 bg-[#EF4444] hover:bg-[#DC2626] text-white rounded-lg transition-colors font-['Poppins',sans-serif] text-[14px] font-medium shadow-sm"
          >
            <Trash2 size={16} strokeWidth={2} />
            Delete ({selectedSurveyIds.length})
          </button>
        )}
        <button
          onClick={() => {
            resetForm();
            setShowAddModal(true);
          }}
          className="flex items-center gap-2 px-4 py-2.5 bg-[#4EBEE3] hover:bg-[#3DA5CA] text-white rounded-lg transition-colors font-['Poppins',sans-serif] text-[14px] font-medium"
        >
          <Plus size={20} strokeWidth={2} />
          <span>Add Survey</span>
        </button>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              <th className="w-[50px] pl-6 pr-2 py-4">
                <input
                  type="checkbox"
                  aria-label="Select all"
                  checked={sortedSurveys.length > 0 && sortedSurveys.every((sv) => selectedSurveyIds.includes(sv.id))}
                  onChange={(e) => setSelectedSurveyIds(e.target.checked ? sortedSurveys.map((sv) => sv.id) : [])}
                  className="w-4 h-4 rounded border-2 border-gray-300 text-[#4EBEE3] focus:ring-2 focus:ring-[#4EBEE3]/20 cursor-pointer"
                />
              </th>
              <th
                className="text-left px-6 py-4 cursor-pointer"
                onClick={() => {
                  setSortColumn('nameEn');
                  setSortDirection(sortColumn === 'nameEn' && sortDirection === 'asc' ? 'desc' : 'asc');
                }}
              >
                <div className="flex items-center gap-1 text-[13px] font-medium text-[#0f1729]/70 font-['Poppins',sans-serif]">
                  <span>Survey Name (EN)</span>
                  <ArrowUpDown size={14} className={sortColumn === 'nameEn' ? 'text-[#4ebee3]' : 'text-gray-400'} />
                </div>
              </th>
              <th
                className="text-left px-6 py-4 cursor-pointer"
                onClick={() => {
                  setSortColumn('nameAr');
                  setSortDirection(sortColumn === 'nameAr' && sortDirection === 'asc' ? 'desc' : 'asc');
                }}
              >
                <div className="flex items-center gap-1 text-[13px] font-medium text-[#0f1729]/70 font-['Poppins',sans-serif]">
                  <span>Survey Name (AR)</span>
                  <ArrowUpDown size={14} className={sortColumn === 'nameAr' ? 'text-[#4ebee3]' : 'text-gray-400'} />
                </div>
              </th>
              <th
                className="text-left px-6 py-4 cursor-pointer"
                onClick={() => {
                  setSortColumn('questions');
                  setSortDirection(sortColumn === 'questions' && sortDirection === 'asc' ? 'desc' : 'asc');
                }}
              >
                <div className="flex items-center gap-1 text-[13px] font-medium text-[#0f1729]/70 font-['Poppins',sans-serif]">
                  <span>Questions</span>
                  <ArrowUpDown size={14} className={sortColumn === 'questions' ? 'text-[#4ebee3]' : 'text-gray-400'} />
                </div>
              </th>
              <th
                className="text-left px-6 py-4 cursor-pointer"
                onClick={() => {
                  setSortColumn('status');
                  setSortDirection(sortColumn === 'status' && sortDirection === 'asc' ? 'desc' : 'asc');
                }}
              >
                <div className="flex items-center gap-1 text-[13px] font-medium text-[#0f1729]/70 font-['Poppins',sans-serif]">
                  <span>Status</span>
                  <ArrowUpDown size={14} className={sortColumn === 'status' ? 'text-[#4ebee3]' : 'text-gray-400'} />
                  <span onClick={(e) => e.stopPropagation()} className="inline-flex">
                    <InfoTip text="Set automatically. A survey is In use while an active feedback option points to it." />
                  </span>
                </div>
              </th>
              <th
                className="text-left px-6 py-4 cursor-pointer"
                onClick={() => {
                  setSortColumn('createdAt');
                  setSortDirection(sortColumn === 'createdAt' && sortDirection === 'asc' ? 'desc' : 'asc');
                }}
              >
                <div className="flex items-center gap-1 text-[13px] font-medium text-[#0f1729]/70 font-['Poppins',sans-serif]">
                  <span>Created At</span>
                  <ArrowUpDown size={14} className={sortColumn === 'createdAt' ? 'text-[#4ebee3]' : 'text-gray-400'} />
                </div>
              </th>
              <th className="text-left px-6 py-4 text-[13px] font-medium text-[#0f1729]/70 font-['Poppins',sans-serif]">
                Actions
              </th>
            </tr>
          </thead>
          <tbody>
            {sortedSurveys.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-6 py-12 text-center">
                  <div className="flex flex-col items-center gap-2">
                    <ListChecks size={48} className="text-gray-300" strokeWidth={1.5} />
                    <p className="text-[14px] text-[#0f1729]/60 font-['Poppins',sans-serif]">
                      {searchQuery ? 'No surveys found' : 'No surveys yet. Create your first survey!'}
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              sortedSurveys.map((survey) => (
                <tr key={survey.id} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="pl-6 pr-2 py-4">
                    <input
                      type="checkbox"
                      aria-label={`Select ${survey.nameEn}`}
                      checked={selectedSurveyIds.includes(survey.id)}
                      onChange={() =>
                        setSelectedSurveyIds((sel) =>
                          sel.includes(survey.id) ? sel.filter((x) => x !== survey.id) : [...sel, survey.id]
                        )
                      }
                      className="w-4 h-4 rounded border-2 border-gray-300 text-[#4EBEE3] focus:ring-2 focus:ring-[#4EBEE3]/20 cursor-pointer"
                    />
                  </td>
                  <td className="px-6 py-4 text-[14px] text-[#0f1729] font-['Poppins',sans-serif]">
                    <InlineEditCell
                      value={survey.nameEn}
                      onSave={(newValue) => handleInlineEdit(survey.id, 'nameEn', newValue)}
                      placeholder="Survey Name (EN)"
                    />
                  </td>
                  <td className="px-6 py-4 text-[14px] text-[#0f1729] font-['Poppins',sans-serif]">
                    <InlineEditCell
                      value={survey.nameAr}
                      onSave={(newValue) => handleInlineEdit(survey.id, 'nameAr', newValue)}
                      placeholder="اسم الاستبيان (عربي)"
                      dir="rtl"
                    />
                  </td>
                  <td className="px-6 py-4 text-[14px] text-[#0f1729] font-['Poppins',sans-serif]">
                    {survey.questions.length}
                  </td>
                  <td className="px-6 py-4">
                    <span
                      className={`inline-flex px-3 py-1 rounded-full text-[12px] font-medium font-['Poppins',sans-serif] whitespace-nowrap ${
                        surveysInUse.has(survey.id) ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {surveysInUse.has(survey.id) ? 'In use' : 'Not in use'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-[14px] text-[#0f1729]/60 font-['Poppins',sans-serif]">
                    {new Date(survey.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          setSurveyForm({
                            nameEn: survey.nameEn,
                            nameAr: survey.nameAr,
                            status: survey.status,
                            welcomeTitleEn: survey.welcomeTitleEn,
                            welcomeTitleAr: survey.welcomeTitleAr,
                            welcomeMessageEn: survey.welcomeMessageEn,
                            welcomeMessageAr: survey.welcomeMessageAr,
                            welcomeImage: survey.welcomeImage || '',
                            questions: survey.questions,
                            thankYouTitleEn: survey.thankYouTitleEn,
                            thankYouTitleAr: survey.thankYouTitleAr,
                            thankYouMessageEn: survey.thankYouMessageEn,
                            thankYouMessageAr: survey.thankYouMessageAr,
                            thankYouImage: survey.thankYouImage || '',
                            showWelcome: surveyShowsWelcome(survey)
                          });
                          setShowPreview(true);
                          setPreviewStep(0);
                          setPreviewAnswers({});
                        }}
                        className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                        title="Preview"
                      >
                        <Eye size={18} className="text-[#4EBEE3]" strokeWidth={2} />
                      </button>
                      <button
                        onClick={() => openEditModal(survey)}
                        className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
                        title="Edit"
                      >
                        <Edit2 size={18} className="text-[#4EBEE3]" strokeWidth={2} />
                      </button>
                      <button
                        onClick={() => {
                          setSurveyToDelete([survey.id]);
                          setShowDeleteConfirm(true);
                        }}
                        className="p-2 hover:bg-red-50 rounded-lg transition-colors"
                        title="Delete"
                      >
                        <Trash2 size={18} className="text-red-500" strokeWidth={2} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      </>
      )}

      {/* Add/Edit Survey Modal - FIXED HEIGHT */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-4xl max-h-[85vh] flex flex-col">
            {/* Modal Header */}
            <div className="px-6 py-5 border-b border-gray-200 flex items-center justify-between shrink-0">
              <div>
                <h2 className="text-[20px] text-[#0f1729] font-['Poppins',sans-serif]">
                  {editingSurvey ? 'Edit Survey' : 'Add Survey'}
                </h2>
                <p className="text-[13px] text-[#0f1729]/60 font-['Poppins',sans-serif] mt-1">
                  Step {currentStep} of 4
                </p>
              </div>
              <button
                onClick={() => {
                  setShowAddModal(false);
                  resetForm();
                }}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X size={20} className="text-gray-500" strokeWidth={2} />
              </button>
            </div>

            {/* Stepper */}
            <div className="px-6 py-4 border-b border-gray-200 shrink-0">
              <div className="flex items-center justify-between">
                {[
                  { step: 1, label: 'Details' },
                  { step: 2, label: 'Questions' },
                  { step: 3, label: 'Thank You' },
                  { step: 4, label: 'Preview' }
                ].map(({ step, label }, index) => (
                  <div key={step} className="flex items-center flex-1">
                    <button
                      onClick={() => {
                        setCurrentStep(step);
                        if (step === 4) {
                          setPreviewStep(0);
                          setPreviewAnswers({});
                        }
                      }}
                      className={`flex items-center gap-2 ${
                        currentStep === step ? 'text-[#4EBEE3]' : 'text-gray-400'
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-full flex items-center justify-center text-[14px] font-medium font-['Poppins',sans-serif] transition-colors ${
                          currentStep === step
                            ? 'bg-[#4EBEE3] text-white'
                            : currentStep > step
                            ? 'bg-[#4EBEE3]/20 text-[#4EBEE3]'
                            : 'bg-gray-100 text-gray-400'
                        }`}
                      >
                        {step}
                      </div>
                      <span className="text-[13px] font-medium font-['Poppins',sans-serif] hidden lg:block">
                        {label}
                      </span>
                    </button>
                    {index < 3 && (
                      <div
                        className={`flex-1 h-0.5 mx-2 ${
                          currentStep > step ? 'bg-[#4EBEE3]' : 'bg-gray-200'
                        }`}
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Modal Content - FIXED HEIGHT WITH SCROLL */}
            <div className="flex-1 overflow-y-auto px-6 py-6">
              {/* Step 1: Details (names + optional welcome screen) */}
              {currentStep === 1 && (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[14px] font-medium text-[#0f1729] font-['Poppins',sans-serif] mb-2">
                      Survey Name (EN) *
                    </label>
                    <input
                      type="text"
                      value={surveyForm.nameEn}
                      onChange={(e) =>
                        setSurveyForm({ ...surveyForm, nameEn: e.target.value })
                      }
                      placeholder="e.g., Patient Experience Survey"
                      className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-[14px] font-['Poppins',sans-serif] focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/20 focus:border-[#4EBEE3]"
                    />
                  </div>

                  <div>
                    <label className="block text-[14px] font-medium text-[#0f1729] font-['Poppins',sans-serif] mb-2">
                      Survey Name (AR) *
                    </label>
                    <input
                      type="text"
                      value={surveyForm.nameAr}
                      onChange={(e) =>
                        setSurveyForm({ ...surveyForm, nameAr: e.target.value })
                      }
                      placeholder="مثال: استبيان تجربة المريض"
                      className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-[14px] font-['Poppins',sans-serif] focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/20 focus:border-[#4EBEE3]"
                      dir="rtl"
                    />
                  </div>
                  </div>

                </div>
              )}

              {currentStep === 1 && (
                <div className="space-y-5 mt-5">
                  <label className="flex items-center justify-between gap-4 p-4 rounded-lg border border-gray-200 cursor-pointer">
                    <span className="flex items-center gap-1.5 text-[14px] font-medium text-[#0f1729] font-['Poppins',sans-serif]">
                      Show a welcome screen
                      <InfoTip text="When off, the survey opens straight on question 1." />
                    </span>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={surveyForm.showWelcome}
                      onClick={() => setSurveyForm({ ...surveyForm, showWelcome: !surveyForm.showWelcome })}
                      className={`w-11 h-6 rounded-full transition-colors relative shrink-0 ${surveyForm.showWelcome ? 'bg-[#14B8A6]' : 'bg-gray-300'}`}
                    >
                      <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${surveyForm.showWelcome ? 'translate-x-5' : ''}`} />
                    </button>
                  </label>
                  {surveyForm.showWelcome && (
                  <div className="space-y-6">
                  <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[14px] font-medium text-[#0f1729] font-['Poppins',sans-serif] mb-2">
                      Welcome Title (EN)
                    </label>
                    <input
                      type="text"
                      value={surveyForm.welcomeTitleEn}
                      onChange={(e) =>
                        setSurveyForm({ ...surveyForm, welcomeTitleEn: e.target.value })
                      }
                      placeholder="e.g., Welcome!"
                      className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-[14px] font-['Poppins',sans-serif] focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/20 focus:border-[#4EBEE3]"
                    />
                  </div>

                  <div>
                    <label className="block text-[14px] font-medium text-[#0f1729] font-['Poppins',sans-serif] mb-2">
                      Welcome Title (AR)
                    </label>
                    <input
                      type="text"
                      value={surveyForm.welcomeTitleAr}
                      onChange={(e) =>
                        setSurveyForm({ ...surveyForm, welcomeTitleAr: e.target.value })
                      }
                      placeholder="مثال: مرحباً!"
                      className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-[14px] font-['Poppins',sans-serif] focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/20 focus:border-[#4EBEE3]"
                      dir="rtl"
                    />
                  </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[14px] font-medium text-[#0f1729] font-['Poppins',sans-serif] mb-2">
                      Welcome Message (EN)
                    </label>
                    <textarea
                      value={surveyForm.welcomeMessageEn}
                      onChange={(e) =>
                        setSurveyForm({ ...surveyForm, welcomeMessageEn: e.target.value })
                      }
                      placeholder="e.g., We value your feedback. Please take a moment to complete this survey."
                      rows={2}
                      className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-[14px] font-['Poppins',sans-serif] focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/20 focus:border-[#4EBEE3] resize-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[14px] font-medium text-[#0f1729] font-['Poppins',sans-serif] mb-2">
                      Welcome Message (AR)
                    </label>
                    <textarea
                      value={surveyForm.welcomeMessageAr}
                      onChange={(e) =>
                        setSurveyForm({ ...surveyForm, welcomeMessageAr: e.target.value })
                      }
                      placeholder="مثال: نحن نقدر ملاحظاتك. يرجى أخذ لحظة لإكمال هذا الاستبيان."
                      rows={2}
                      className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-[14px] font-['Poppins',sans-serif] focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/20 focus:border-[#4EBEE3] resize-none"
                      dir="rtl"
                    />
                  </div>
                  </div>

                </div>
                  )}
                </div>
              )}

              {/* Step 2: Questions */}
              {currentStep === 2 && (
                <div className="space-y-4">
                  <div className="sticky -top-6 z-10 -mx-6 -mt-6 mb-4 px-6 py-3 bg-white/95 backdrop-blur border-b border-gray-100 flex items-center justify-between gap-3">
                    <h3 className="text-[16px] font-medium text-[#0f1729] font-['Poppins',sans-serif] min-w-0 truncate">
                      Survey Questions
                      <span className="ml-2 text-[12px] font-normal text-gray-500">({surveyForm.questions.length})</span>
                    </h3>
                    <button
                      type="button"
                      onClick={addQuestion}
                      aria-label="Add question"
                      className="shrink-0 flex items-center gap-1.5 px-3 py-1.5 bg-[#4EBEE3] hover:bg-[#3DA5CA] text-white rounded-lg transition-colors font-['Poppins',sans-serif] text-[13px] font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-[#16274D] focus-visible:ring-offset-2"
                    >
                      <Plus size={16} strokeWidth={2} />
                      Add question
                    </button>
                  </div>

                  {surveyForm.questions.length === 0 ? (
                    <div className="text-center py-12 bg-gray-50 rounded-lg border-2 border-dashed border-gray-200">
                      <p className="text-[14px] text-[#0f1729]/60 font-['Poppins',sans-serif]">
                        No questions yet. Click "Add Question" to get started.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {surveyForm.questions.map((question, index) => (
                        <div
                          key={question.id}
                          data-question-id={question.id}
                          draggable
                          onDragStart={(e) => handleDragStart(e, index)}
                          onDragOver={(e) => handleDragOver(e, index)}
                          onDragLeave={handleDragLeave}
                          onDrop={(e) => handleDrop(e, index)}
                          onDragEnd={handleDragEnd}
                          className={`bg-gray-50 rounded-lg p-3 border-2 transition-all ${
                            dragOverIndex === index && draggedQuestion !== index
                              ? 'border-[#4EBEE3] bg-[#4EBEE3]/5'
                              : 'border-gray-200'
                          } ${draggedQuestion === index ? 'opacity-50' : ''}`}
                        >
                          <div className="flex items-start gap-3">
                            <button className="mt-2 cursor-move p-1 hover:bg-gray-200 rounded">
                              <GripVertical size={18} className="text-gray-400" strokeWidth={2} />
                            </button>
                            <div className="flex-1 space-y-3">
                              <div className="grid grid-cols-2 gap-3">
                                <div>
                                  <label className="block text-[12px] font-medium text-[#0f1729] font-['Poppins',sans-serif] mb-1.5">
                                    Question {index + 1} (EN)
                                  </label>
                                  <input
                                    ref={(el) => {
                                      if (el) questionFirstInputRefs.current.set(question.id, el);
                                      else questionFirstInputRefs.current.delete(question.id);
                                    }}
                                    type="text"
                                    value={question.questionEn}
                                    onChange={(e) =>
                                      updateQuestion(index, 'questionEn', e.target.value)
                                    }
                                    placeholder="Enter question"
                                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-[13px] font-['Poppins',sans-serif] focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/20 focus:border-[#4EBEE3]"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[12px] font-medium text-[#0f1729] font-['Poppins',sans-serif] mb-1.5">
                                    Question {index + 1} (AR)
                                  </label>
                                  <input
                                    type="text"
                                    value={question.questionAr}
                                    onChange={(e) =>
                                      updateQuestion(index, 'questionAr', e.target.value)
                                    }
                                    placeholder="أدخل السؤال"
                                    className="w-full px-3 py-2 border border-gray-200 rounded-lg text-[13px] font-['Poppins',sans-serif] focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/20 focus:border-[#4EBEE3]"
                                    dir="rtl"
                                  />
                                </div>
                              </div>

                              <div>
                                <label className="block text-[12px] font-medium text-[#0f1729] font-['Poppins',sans-serif] mb-1.5">
                                  Answer Type
                                </label>
                                <select
                                  value={question.answerType}
                                  onChange={(e) => {
                                    const value = e.target.value as Question['answerType'];
                                    updateQuestion(index, 'answerType', value);
                                    if (value !== 'custom') {
                                      updateQuestion(index, 'customOptions', undefined);
                                    }
                                  }}
                                  className="w-full px-3 py-2 pr-8 border border-gray-200 rounded-lg text-[13px] font-['Poppins',sans-serif] focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/20 focus:border-[#4EBEE3] appearance-none cursor-pointer bg-white"
                                  style={{
                                    backgroundImage: `url("data:image/svg+xml,%3Csvg width='12' height='8' viewBox='0 0 12 8' fill='none' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M1 1.5L6 6.5L11 1.5' stroke='%23666' stroke-width='1.5' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E")`,
                                    backgroundRepeat: 'no-repeat',
                                    backgroundPosition: 'right 8px center',
                                    backgroundSize: '10px'
                                  }}
                                >
                                  {Object.entries(ANSWER_SCALE_TEMPLATES).map(([key, template]) => (
                                    <option key={key} value={key}>
                                      {template.label}
                                    </option>
                                  ))}
                                </select>
                              </div>

                              {/* Custom Options */}
                              {question.answerType === 'custom' && (
                                <div className="space-y-2 pl-3 border-l-2 border-[#4EBEE3]/30">
                                  <p className="text-[12px] font-medium text-[#0f1729] font-['Poppins',sans-serif]">
                                    Custom Answer Options
                                  </p>
                                  {[1, 2, 3, 4, 5].map((num) => (
                                    <div key={num} className="grid grid-cols-2 gap-2">
                                      <input
                                        type="text"
                                        value={
                                          question.customOptions?.[`option${num}En` as keyof typeof question.customOptions] || ''
                                        }
                                        onChange={(e) => {
                                          const customOptions = question.customOptions || {
                                            option1En: '',
                                            option1Ar: '',
                                            option2En: '',
                                            option2Ar: '',
                                            option3En: '',
                                            option3Ar: '',
                                            option4En: '',
                                            option4Ar: '',
                                            option5En: '',
                                            option5Ar: ''
                                          };
                                          updateQuestion(index, 'customOptions', {
                                            ...customOptions,
                                            [`option${num}En`]: e.target.value
                                          });
                                        }}
                                        placeholder={`Option ${num} (EN)`}
                                        className="px-3 py-1.5 border border-gray-200 rounded-lg text-[12px] font-['Poppins',sans-serif] focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/20 focus:border-[#4EBEE3]"
                                      />
                                      <input
                                        type="text"
                                        value={
                                          question.customOptions?.[`option${num}Ar` as keyof typeof question.customOptions] || ''
                                        }
                                        onChange={(e) => {
                                          const customOptions = question.customOptions || {
                                            option1En: '',
                                            option1Ar: '',
                                            option2En: '',
                                            option2Ar: '',
                                            option3En: '',
                                            option3Ar: '',
                                            option4En: '',
                                            option4Ar: '',
                                            option5En: '',
                                            option5Ar: ''
                                          };
                                          updateQuestion(index, 'customOptions', {
                                            ...customOptions,
                                            [`option${num}Ar`]: e.target.value
                                          });
                                        }}
                                        placeholder={`الخيار ${num} (AR)`}
                                        className="px-3 py-1.5 border border-gray-200 rounded-lg text-[12px] font-['Poppins',sans-serif] focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/20 focus:border-[#4EBEE3]"
                                        dir="rtl"
                                      />
                                    </div>
                                  ))}
                                </div>
                              )}

                              {/* Preview Options */}
                              {question.answerType !== 'custom' && (
                                <div className="bg-white rounded-lg p-2 border border-gray-200">
                                  <p className="text-[11px] font-medium text-[#0f1729]/70 font-['Poppins',sans-serif] mb-1.5">
                                    Preview:
                                  </p>
                                  <div className="flex gap-1.5 flex-wrap">
                                    {ANSWER_SCALE_TEMPLATES[question.answerType].options.en.map(
                                      (option, i) => (
                                        <div
                                          key={i}
                                          className={`px-2 py-1 rounded text-[11px] font-['Poppins',sans-serif] ${
                                            question.answerType === 'emoji'
                                              ? 'bg-gray-100 text-[16px]'
                                              : 'bg-[#4EBEE3]/10 text-[#0f1729]'
                                          }`}
                                        >
                                          {option}
                                        </div>
                                      )
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                            <button
                              onClick={() => deleteQuestion(index)}
                              className="p-2 hover:bg-red-50 rounded-lg transition-colors"
                            >
                              <Trash2 size={16} className="text-red-500" strokeWidth={2} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Step 3: Thank You Screen */}
              {currentStep === 3 && (
                <div className="space-y-6">
                  <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[14px] font-medium text-[#0f1729] font-['Poppins',sans-serif] mb-2">
                      Thank You Title (EN)
                    </label>
                    <input
                      type="text"
                      value={surveyForm.thankYouTitleEn}
                      onChange={(e) =>
                        setSurveyForm({ ...surveyForm, thankYouTitleEn: e.target.value })
                      }
                      placeholder="e.g., Thank You!"
                      className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-[14px] font-['Poppins',sans-serif] focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/20 focus:border-[#4EBEE3]"
                    />
                  </div>

                  <div>
                    <label className="block text-[14px] font-medium text-[#0f1729] font-['Poppins',sans-serif] mb-2">
                      Thank You Title (AR)
                    </label>
                    <input
                      type="text"
                      value={surveyForm.thankYouTitleAr}
                      onChange={(e) =>
                        setSurveyForm({ ...surveyForm, thankYouTitleAr: e.target.value })
                      }
                      placeholder="مثال: شكراً لك!"
                      className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-[14px] font-['Poppins',sans-serif] focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/20 focus:border-[#4EBEE3]"
                      dir="rtl"
                    />
                  </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[14px] font-medium text-[#0f1729] font-['Poppins',sans-serif] mb-2">
                      Thank You Message (EN)
                    </label>
                    <textarea
                      value={surveyForm.thankYouMessageEn}
                      onChange={(e) =>
                        setSurveyForm({ ...surveyForm, thankYouMessageEn: e.target.value })
                      }
                      placeholder="e.g., Your feedback is valuable to us. Thank you for your time!"
                      rows={2}
                      className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-[14px] font-['Poppins',sans-serif] focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/20 focus:border-[#4EBEE3] resize-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[14px] font-medium text-[#0f1729] font-['Poppins',sans-serif] mb-2">
                      Thank You Message (AR)
                    </label>
                    <textarea
                      value={surveyForm.thankYouMessageAr}
                      onChange={(e) =>
                        setSurveyForm({ ...surveyForm, thankYouMessageAr: e.target.value })
                      }
                      placeholder="مثال: ملاحظاتك قيمة بالنسبة لنا. شكرا لوقتك!"
                      rows={2}
                      className="w-full px-4 py-2.5 border border-gray-200 rounded-lg text-[14px] font-['Poppins',sans-serif] focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/20 focus:border-[#4EBEE3] resize-none"
                      dir="rtl"
                    />
                  </div>
                  </div>

                </div>
              )}

              {/* Step 4: Preview — the real patient screens, interactive */}
              {currentStep === 4 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="flex items-center gap-1.5 text-[14px] font-medium text-[#16274D] font-['Poppins',sans-serif]">
                      Patient screen
                      <InfoTip text="Tap answers to move through the survey, as patients do." />
                    </span>
                    <LangSwitch lang={previewLanguage} onChange={setPreviewLanguage} />
                  </div>
                  <ScaledScreen>
                    <TerminalFrame title={previewTitle} lang={previewLanguage}>
                      <PatientSurveyFlow survey={toPatientSurvey(surveyForm)} lang={previewLanguage} />
                    </TerminalFrame>
                  </ScaledScreen>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-gray-200 flex items-center justify-between shrink-0">
              <button
                onClick={() => {
                  if (currentStep > 1) {
                    setCurrentStep(currentStep - 1);
                  } else {
                    setShowAddModal(false);
                    resetForm();
                  }
                }}
                className="px-4 py-2 text-[14px] font-medium text-gray-700 hover:bg-gray-100 rounded-lg transition-colors font-['Poppins',sans-serif]"
              >
                {currentStep === 1 ? 'Cancel' : 'Back'}
              </button>

              <div className="flex gap-2">
                {currentStep < 4 ? (
                  <button
                    onClick={() => setCurrentStep(currentStep + 1)}
                    className="px-6 py-2 bg-[#4EBEE3] hover:bg-[#3DA5CA] text-white rounded-lg transition-colors font-['Poppins',sans-serif] text-[14px] font-medium"
                  >
                    Next
                  </button>
                ) : (
                  <button
                    onClick={editingSurvey ? handleEditSurvey : handleAddSurvey}
                    className="px-6 py-2 bg-[#4EBEE3] hover:bg-[#3DA5CA] text-white rounded-lg transition-colors font-['Poppins',sans-serif] text-[14px] font-medium"
                  >
                    {editingSurvey ? 'Update Survey' : 'Create Survey'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Preview Modal — the real patient screens, interactive */}
      {showPreview && (
        <div
          className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4"
          onMouseDown={(e) => e.target === e.currentTarget && setShowPreview(false)}
        >
          <div role="dialog" aria-modal="true" aria-label="Survey preview" className="bg-white rounded-xl w-full max-w-5xl max-h-[92vh] overflow-y-auto">
            <div className="px-6 pt-5 pb-3 flex items-center justify-between">
              <h2 className="text-[18px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">Survey Preview</h2>
              <div className="flex items-center gap-3">
                <LangSwitch lang={previewLanguage} onChange={setPreviewLanguage} />
                <button onClick={() => setShowPreview(false)} className="p-2 hover:bg-gray-100 rounded-lg transition-colors" aria-label="Close">
                  <X size={20} className="text-gray-500" strokeWidth={2} />
                </button>
              </div>
            </div>
            <div className="px-6 pb-6">
              <ScaledScreen>
                <TerminalFrame title={previewTitle} lang={previewLanguage}>
                  <PatientSurveyFlow survey={toPatientSurvey(surveyForm)} lang={previewLanguage} />
                </TerminalFrame>
              </ScaledScreen>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-md p-6">
            <h3 className="text-[18px] font-medium text-[#0f1729] font-['Poppins',sans-serif] mb-2">
              {surveyToDelete && surveyToDelete.length > 1 ? `Delete ${surveyToDelete.length} Surveys` : 'Delete Survey'}
            </h3>
            <p className="text-[14px] text-[#0f1729]/60 font-['Poppins',sans-serif] mb-6">
              {surveyToDelete && surveyToDelete.length > 1 ? 'Are you sure you want to delete these surveys?' : 'Are you sure you want to delete this survey?'} Any feedback option using {surveyToDelete && surveyToDelete.length > 1 ? 'them' : 'it'} is removed too. This action cannot be undone.
            </p>
            <div className="flex gap-3 justify-end">
              <button
                onClick={() => {
                  setShowDeleteConfirm(false);
                  setSurveyToDelete(null);
                }}
                className="px-4 py-2 text-[14px] font-medium text-gray-700 hover:bg-gray-100 rounded-lg transition-colors font-['Poppins',sans-serif]"
              >
                Cancel
              </button>
              <button
                onClick={() => surveyToDelete && handleDelete(surveyToDelete)}
                className="px-4 py-2 bg-red-500 hover:bg-red-600 text-white rounded-lg transition-colors font-['Poppins',sans-serif] text-[14px] font-medium"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

