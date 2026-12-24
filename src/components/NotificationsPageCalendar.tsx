import { useMemo, useState, type ReactNode } from 'react';
import { Plus, Search, Trash2, Bell, ChevronLeft, ChevronRight, Calendar as CalendarIcon, List, Clock, Users, X, Edit3, Repeat, Send, RefreshCw, Tv } from 'lucide-react';
import { toast } from 'sonner@2.0.3';
import { MultiSelectDropdown, SingleSelectDropdown } from './UnifiedDropdown';
import { useAdminDb } from '../admin/store/adminStore';
import { currentSiteId } from '../backend/sync';
import { placeLabel } from '../services/careSuiteService';
import { getTabletFields } from '../usage/overrides';
import { DAY_NAMES, READY_MESSAGES, deleteNotice, dueOn, hospitalNow, isSent, saveNotice, useNotices, type Notice, type NoticeDraft } from '../services/screenNotifications';

/** Monitoring → Notifications: messages to the hospital's screens, now, at a time, or repeating. */

type Status = 'Sent' | 'Scheduled';
const statusOf = (n: NoticeDraft): Status => (isSent(n) ? 'Sent' : 'Scheduled');
const dayOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const isPast = (d: Date | null) => !!d && dayOf(d) < hospitalNow().date;
const shownText = (n: Notice) => (n.repeat ? (n.shown ? `Shown ${n.shown} ${n.shown === 1 ? 'time' : 'times'}` : 'Not shown yet') : n.shown ? `Shown on ${n.shown} ${n.shown === 1 ? 'screen' : 'screens'}` : 'Not shown on any screen yet');

/** "101, 102-1": a room, or one bed of a room. */
const readRooms = (text: string) => text.split(/[,،\n]/).map((x) => x.trim()).filter(Boolean).map((x) => { const m = /^(.*\S)\s*-\s*(\d{1,2})$/.exec(x); return m ? { room: m[1], bed: m[2] } : { room: x, bed: '' }; });

type To = 'all' | 'groups' | 'rooms';
interface Form extends NoticeDraft { to: To; roomsText: string; now: boolean }
const emptyForm = (date = ''): Form => ({
  titleEn: '', titleAr: '', bodyEn: '', bodyAr: '', showAs: 'card', groups: [], rooms: [], date, time: date ? '09:00' : '', repeat: null, days: [], day: null, until: null,
  to: 'all', roomsText: '', now: false,
});

export default function NotificationsPageCalendar() {
  const { rows: notifications, status, error } = useNotices();
  const site = currentSiteId();
  const { groups: allGroups } = useAdminDb();
  const groups = useMemo(() => allGroups.filter((g) => g.orgId === site && g.active !== false), [allGroups, site]);
  const audience = (n: NoticeDraft) => [
    ...n.groups.map((id) => groups.find((g) => g.id === id)?.name ?? 'Deleted group'),
    ...n.rooms.map((r) => (r.bed ? placeLabel(r.room, r.bed) : `Room ${r.room}`)),
  ].join(', ') || 'All rooms';
  const [saving, setSaving] = useState(false);
  const [viewMode, setViewMode] = useState<'list' | 'calendar'>('calendar');
  const [currentDate, setCurrentDate] = useState(new Date());
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'All' | 'Sent' | 'Scheduled'>('All');
  const [showAddEditModal, setShowAddEditModal] = useState(false);
  const [editingNotification, setEditingNotification] = useState<Notice | null>(null);
  const [formData, setFormData] = useState<Form>(emptyForm);

  // Filter notifications
  const filteredNotifications = notifications.filter(n => {
    const matchesSearch = 
      n.titleEn.toLowerCase().includes(searchQuery.toLowerCase()) ||
      n.bodyEn.toLowerCase().includes(searchQuery.toLowerCase()) ||
      n.titleAr.includes(searchQuery) ||
      n.bodyAr.includes(searchQuery);
    
    const matchesStatus = filterStatus === 'All' || statusOf(n) === filterStatus;
    
    return matchesSearch && matchesStatus;
  });

  // Calendar helpers
  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay();
    
    return { daysInMonth, startingDayOfWeek, year, month };
  };

  const getNotificationsForDate = (date: Date) => filteredNotifications.filter((n) => dueOn(n, dayOf(date)));

  const { daysInMonth, startingDayOfWeek, year, month } = getDaysInMonth(currentDate);

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  const goToPreviousMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const goToNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const goToToday = () => {
    setCurrentDate(new Date());
  };

  const isToday = (day: number) => {
    const today = new Date();
    return today.getDate() === day && 
           today.getMonth() === month && 
           today.getFullYear() === year;
  };

  const isSelectedDate = (day: number) => {
    if (!selectedDate) return false;
    return selectedDate.getDate() === day && 
           selectedDate.getMonth() === month && 
           selectedDate.getFullYear() === year;
  };

  // Calculate metrics
  const totalScheduled = notifications.filter((n) => statusOf(n) === 'Scheduled').length;
  const totalSent = notifications.length - totalScheduled;
  const inMonth = (n: Notice) => Array.from({ length: daysInMonth }, (_, i) => dayOf(new Date(year, month, i + 1))).filter((d) => dueOn(n, d));
  const now = hospitalNow();
  const passed = (n: Notice, d: string) => d < now.date || (d === now.date && n.time <= now.time);
  const upcomingThisMonth = notifications.reduce((sum, n) => sum + inMonth(n).filter((d) => !passed(n, d)).length, 0);
  const sentThisMonth = notifications.reduce((sum, n) => sum + inMonth(n).filter((d) => passed(n, d)).length, 0);

  // Modal handlers
  const openForm = (form: Form, editing: Notice | null = null) => { setEditingNotification(editing); setFormData(form); setShowAddEditModal(true); };
  const openAddModal = () => openForm(emptyForm());
  const openAddModalForDate = (date: Date) => openForm(emptyForm(dayOf(date)));
  const openEditModal = (n: Notice) => openForm({
    ...n, to: n.groups.length ? 'groups' : n.rooms.length ? 'rooms' : 'all', roomsText: n.rooms.map((r) => (r.bed ? `${r.room}-${r.bed}` : r.room)).join(', '), now: false,
  }, n);

  const handleSaveNotification = async () => {
    const f = formData;
    if (!f.titleEn.trim() || !f.titleAr.trim()) return void toast.error('Please provide both English and Arabic titles');
    if (!!f.bodyEn.trim() !== !!f.bodyAr.trim()) return void toast.error('Please provide the message in both English and Arabic');
    const rooms = f.to === 'rooms' ? readRooms(f.roomsText) : [];
    if (f.to === 'groups' && !f.groups.length) return void toast.error('Please select at least one group');
    if (f.to === 'rooms' && !rooms.length) return void toast.error('Please write at least one room');
    if (!f.now) {
      if (!f.date || !f.time) return void toast.error('Please provide schedule date and time');
      if (!f.repeat && isSent(f)) return void toast.error('This time has passed. Choose a later one, or Send Now');
      if (f.repeat === 'weekly' && !f.days.length) return void toast.error('Please select at least one day for weekly recurrence');
    }
    setSaving(true);
    const saved = await saveNotice({ ...f, ...(f.now ? { ...hospitalNow(), repeat: null } : {}), groups: f.to === 'groups' ? f.groups : [], rooms }, editingNotification?.id);
    setSaving(false);
    if (!saved) return;
    toast.success(f.now ? 'Sent to the screens' : editingNotification ? 'Notification updated' : f.repeat ? 'Repeating notification scheduled' : 'Notification scheduled');
    setShowAddEditModal(false);
    setEditingNotification(null);
  };

  const handleDeleteNotification = async (n: Notice) => {
    if (await deleteNotice(n.id)) toast.success('Notification deleted', { action: { label: 'Undo', onClick: () => void saveNotice(n) } });
  };
  /** One that repeats keeps its times, so a copy goes out now. */
  const sendNow = async (n: Notice, copy: boolean) => {
    if (await saveNotice({ ...n, ...hospitalNow(), repeat: null }, copy || n.repeat ? undefined : n.id)) toast.success('Sent to the screens');
  };

  // Handle date click - Google Calendar style
  const handleDateClick = (date: Date) => {
    const dayNotifications = getNotificationsForDate(date);
    
    if (dayNotifications.length === 0) {
      // Empty date - check if it's past
      if (isPast(date)) {
        toast.error('Cannot add notifications to past dates');
        return;
      }
      // Open add modal for future/today dates
      openAddModalForDate(date);
    } else {
      // Has notifications - show in side panel (works for past and future)
      setSelectedDate(date);
    }
  };

  const card = (n: Notice, compact = false) => {
    const sent = statusOf(n) === 'Sent';
    const act = (label: string, icon: ReactNode, onClick: () => void, tone: string) => (
      <button key={label} onClick={onClick} title={label} className={`flex items-center gap-1.5 rounded-lg transition-colors font-['Poppins',sans-serif] font-medium ${compact ? 'px-2 py-1 text-[11px]' : 'px-3 py-2 text-[13px]'} ${tone}`}>{icon}{label}</button>
    );
    const s = compact ? 12 : 16;
    return (
      <div key={n.id} className={`rounded-lg border-2 transition-all ${compact ? 'p-3' : 'p-4'} ${sent ? 'bg-green-50 border-green-200' : 'bg-[#4EBEE3]/5 border-[#4EBEE3]/30 hover:border-[#4EBEE3]'}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex-1 min-w-0 font-['Poppins',sans-serif]">
            <h4 className={`font-semibold text-[#16274D] ${compact ? 'text-[13px]' : 'text-[15px]'}`}>{n.titleEn}</h4>
            <h4 className={`font-semibold text-[#16274D]/80 mb-1 ${compact ? 'text-[12px]' : 'text-[14px]'}`} dir="rtl">{n.titleAr}</h4>
            {n.bodyEn && <p className={`text-gray-600 ${compact ? 'text-[12px] line-clamp-2' : 'text-[13px]'}`}>{n.bodyEn}</p>}
            {n.bodyAr && <p className={`text-gray-500 ${compact ? 'text-[11px] line-clamp-2' : 'text-[12px]'}`} dir="rtl">{n.bodyAr}</p>}
          </div>
          <span className={`px-2 py-1 rounded-full font-['Poppins',sans-serif] font-medium shrink-0 ${compact ? 'text-[10px]' : 'text-[11px]'} ${sent ? 'bg-green-200 text-green-800' : 'bg-[#4EBEE3]/20 text-[#1d7da3]'}`}>{sent ? 'Sent' : 'Scheduled'}</span>
        </div>
        <div className={`flex items-center flex-wrap gap-x-4 gap-y-1 mt-2 text-gray-600 font-['Poppins',sans-serif] ${compact ? 'text-[11px]' : 'text-[12px]'}`}>
          {!compact && <span className="flex items-center gap-1"><CalendarIcon size={14} />{n.date}</span>}
          <span className="flex items-center gap-1"><Clock size={14} />{n.time}</span>
          {n.repeat && <span className="flex items-center gap-1 text-purple-600"><Repeat size={14} /><span className="capitalize">{n.repeat}</span></span>}
          <span className="flex items-center gap-1"><Users size={14} />{audience(n)}</span>
          {(sent || n.shown > 0) && <span className={`flex items-center gap-1 ${n.shown ? 'text-green-700' : 'text-[#b9770b]'}`}><Tv size={14} />{shownText(n)}</span>}
        </div>
        <div className="flex items-center gap-1 mt-2">
          {act(sent ? 'Send Again' : 'Send Now', sent ? <RefreshCw size={s} /> : <Send size={s} />, () => void sendNow(n, sent), sent ? 'text-[#4EBEE3] hover:bg-[#4EBEE3]/10' : 'text-green-600 hover:bg-green-50')}
          {!sent && act('Edit', <Edit3 size={s} />, () => openEditModal(n), 'text-gray-600 hover:bg-gray-100')}
          {act('Delete', <Trash2 size={s} />, () => void handleDeleteNotification(n), 'text-red-600 hover:bg-red-50')}
        </div>
      </div>
    );
  };
  const pill = (on: boolean) => `flex-1 px-4 py-2 rounded-lg text-[13px] font-medium font-['Poppins',sans-serif] transition-all ${on ? 'bg-[#4EBEE3] text-white shadow-sm' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`;
  const set = (patch: Partial<Form>) => setFormData((f) => ({ ...f, ...patch }));
  const knownRooms = [...new Set(Object.values(getTabletFields()).filter((t) => t.roomNo).map((t) => (t.bedNo ? `${t.roomNo}-${t.bedNo}` : t.roomNo!)))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  return (
    <div className="h-full overflow-auto p-8">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-[#4EBEE3]/10 rounded-lg flex items-center justify-center">
              <Bell size={20} className="text-[#4EBEE3]" strokeWidth={2} />
            </div>
            <div>
              <h2 className="text-[24px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">
                Notifications
              </h2>
              <p className="text-[14px] text-[#6B7280] font-['Poppins',sans-serif]">
                {error ?? (status === 'connecting' ? 'Loading…' : 'Messages to the screens in patient rooms')}
              </p>
            </div>
          </div>

          {/* View Toggle */}
          <div className="flex items-center gap-2 bg-gray-100 p-1 rounded-lg">
            <button
              onClick={() => setViewMode('calendar')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all font-['Poppins',sans-serif] text-[13px] font-medium ${
                viewMode === 'calendar'
                  ? 'bg-white text-[#4EBEE3] shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <CalendarIcon size={16} />
              Calendar
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-all font-['Poppins',sans-serif] text-[13px] font-medium ${
                viewMode === 'list'
                  ? 'bg-white text-[#4EBEE3] shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <List size={16} />
              List
            </button>
          </div>
        </div>
      </div>

      {/* Metrics Cards */}
      <div className="grid grid-cols-3 gap-4 mb-6">
        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12px] text-gray-600 font-['Poppins',sans-serif]">Total Scheduled</span>
            <Clock size={16} className="text-[#4EBEE3]" />
          </div>
          <div className="text-[28px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">
            {totalScheduled}
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12px] text-gray-600 font-['Poppins',sans-serif]">Total Sent</span>
            <Bell size={16} className="text-green-500" />
          </div>
          <div className="text-[28px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">
            {totalSent}
          </div>
        </div>

        <div className="bg-white rounded-lg border border-gray-200 p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[12px] text-gray-600 font-['Poppins',sans-serif]">This Month ({monthNames[month]})</span>
            <CalendarIcon size={16} className="text-purple-500" />
          </div>
          <div className="flex items-baseline gap-2">
            <div className="text-[28px] font-semibold text-[#4EBEE3] font-['Poppins',sans-serif]">
              {upcomingThisMonth}
            </div>
            <div className="text-[16px] text-gray-400 font-['Poppins',sans-serif]">/</div>
            <div className="text-[28px] font-semibold text-green-600 font-['Poppins',sans-serif]">
              {sentThisMonth}
            </div>
          </div>
          <div className="flex items-center gap-3 mt-1">
            <span className="text-[11px] text-[#4EBEE3] font-['Poppins',sans-serif]">Scheduled</span>
            <span className="text-[11px] text-green-600 font-['Poppins',sans-serif]">Sent</span>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center justify-between mb-6 gap-4">
        <div className="flex items-center gap-3 flex-1">
          {/* Search */}
          <div className="relative flex-1 max-w-md">
            <Search 
              size={18} 
              className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" 
              strokeWidth={2}
            />
            <input
              type="text"
              placeholder="Search notifications..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/50 focus:border-[#4EBEE3] transition-all text-[14px] font-['Poppins',sans-serif]"
            />
          </div>

          {/* Status Filter */}
          <div className="shrink-0 w-[140px]">
            <SingleSelectDropdown
              options={['All', 'Sent', 'Scheduled']}
              value={filterStatus}
              onChange={(value) => setFilterStatus(value as 'All' | 'Sent' | 'Scheduled')}
              placeholder="Status"
            />
          </div>
        </div>

        <button
          onClick={openAddModal}
          className="flex items-center gap-2 px-5 py-3 rounded-lg transition-colors font-['Poppins',sans-serif] text-[14px] font-medium bg-[#4EBEE3] hover:bg-[#3DA5CA] text-white shadow-sm"
        >
          <Plus size={18} strokeWidth={2} />
          Add Notification
        </button>
      </div>

      {viewMode === 'calendar' ? (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Calendar */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
              {/* Calendar Header */}
              <div className="bg-[#F8FAFC] border-b border-gray-200 p-4">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-[18px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">
                    {monthNames[month]} {year}
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={goToToday}
                      className="px-3 py-1.5 text-[13px] text-[#4EBEE3] hover:bg-[#4EBEE3]/10 rounded-lg transition-colors font-['Poppins',sans-serif] font-medium"
                    >
                      Today
                    </button>
                    <button
                      onClick={goToPreviousMonth}
                      className="p-2 hover:bg-gray-200 rounded-lg transition-colors"
                    >
                      <ChevronLeft size={18} className="text-gray-600" />
                    </button>
                    <button
                      onClick={goToNextMonth}
                      className="p-2 hover:bg-gray-200 rounded-lg transition-colors"
                    >
                      <ChevronRight size={18} className="text-gray-600" />
                    </button>
                  </div>
                </div>

                {/* Day headers */}
                <div className="grid grid-cols-7 gap-2">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                    <div
                      key={day}
                      className="text-center text-[12px] font-semibold text-gray-600 font-['Poppins',sans-serif] py-2"
                    >
                      {day}
                    </div>
                  ))}
                </div>
              </div>

              {/* Calendar Grid */}
              <div className="p-4">
                <div className="grid grid-cols-7 gap-2">
                  {/* Empty cells for days before month starts */}
                  {Array.from({ length: startingDayOfWeek }).map((_, index) => (
                    <div key={`empty-${index}`} className="aspect-square" />
                  ))}

                  {/* Days of the month */}
                  {Array.from({ length: daysInMonth }).map((_, index) => {
                    const day = index + 1;
                    const date = new Date(year, month, day);
                    const dayNotifications = getNotificationsForDate(date);
                    const scheduledCount = dayNotifications.filter(n => !passed(n, dayOf(date))).length;
                    const sentCount = dayNotifications.length - scheduledCount;

                    return (
                      <button
                        key={day}
                        onClick={() => handleDateClick(date)}
                        className={`aspect-square p-2 rounded-lg transition-all relative group ${
                          isToday(day)
                            ? 'bg-[#4EBEE3] text-white shadow-md'
                            : isSelectedDate(day)
                            ? 'bg-[#4EBEE3]/20 border-2 border-[#4EBEE3]'
                            : dayNotifications.length > 0
                            ? 'bg-[#4EBEE3]/5 hover:bg-[#4EBEE3]/10 border border-[#4EBEE3]/20'
                            : 'hover:bg-gray-100'
                        }`}
                      >
                        <div className={`text-[14px] font-medium font-['Poppins',sans-serif] ${
                          isToday(day) ? 'text-white' : 'text-[#16274D]'
                        }`}>
                          {day}
                        </div>

                        {/* Notification indicators */}
                        {dayNotifications.length > 0 && (
                          <div className="absolute bottom-1 left-1/2 -translate-x-1/2 flex gap-1">
                            {scheduledCount > 0 && (
                              <div className={`w-1.5 h-1.5 rounded-full ${
                                isToday(day) ? 'bg-white' : 'bg-[#4EBEE3]'
                              }`} />
                            )}
                            {sentCount > 0 && (
                              <div className={`w-1.5 h-1.5 rounded-full ${
                                isToday(day) ? 'bg-white/70' : 'bg-green-500'
                              }`} />
                            )}
                          </div>
                        )}

                        {/* Hover tooltip */}
                        {dayNotifications.length > 0 && (
                          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 opacity-0 group-hover:opacity-100 pointer-events-none transition-opacity z-10 bg-[#0f1729] text-white text-[11px] px-2 py-1 rounded font-['Poppins',sans-serif] whitespace-nowrap">
                            {dayNotifications.length} notification{dayNotifications.length > 1 ? 's' : ''}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Legend */}
              <div className="border-t border-gray-200 p-4 bg-gray-50">
                <div className="flex items-center justify-center gap-6">
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-[#4EBEE3]" />
                    <span className="text-[12px] text-gray-600 font-['Poppins',sans-serif]">Scheduled</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-green-500" />
                    <span className="text-[12px] text-gray-600 font-['Poppins',sans-serif]">Sent</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full bg-[#4EBEE3] ring-2 ring-[#4EBEE3] ring-offset-1" />
                    <span className="text-[12px] text-gray-600 font-['Poppins',sans-serif]">Today</span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Side Panel - Selected Date Details */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-xl border border-gray-200 overflow-hidden sticky top-8">
              <div className="bg-[#F8FAFC] border-b border-gray-200 p-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-[16px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">
                    {selectedDate 
                      ? `${monthNames[selectedDate.getMonth()]} ${selectedDate.getDate()}, ${selectedDate.getFullYear()}`
                      : 'Select a date'
                    }
                  </h3>
                  {selectedDate && (
                    <button
                      onClick={() => setSelectedDate(null)}
                      className="p-1 hover:bg-gray-200 rounded transition-colors"
                    >
                      <X size={16} className="text-gray-600" />
                    </button>
                  )}
                </div>
              </div>

              <div className="p-4 max-h-[600px] overflow-y-auto">
                {selectedDate ? (
                  <>
                    {/* Add button for selected date */}
                    <button
                      onClick={() => openAddModalForDate(selectedDate)}
                      disabled={isPast(selectedDate)}
                      className="w-full mb-3 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg transition-colors font-['Poppins',sans-serif] text-[13px] font-medium bg-[#4EBEE3] hover:bg-[#3DA5CA] text-white shadow-sm disabled:bg-gray-100 disabled:text-gray-400 disabled:shadow-none disabled:cursor-not-allowed"
                    >
                      <Plus size={16} strokeWidth={2} />
                      Add Notification to this Date
                    </button>

                    {getNotificationsForDate(selectedDate).length === 0 ? (
                      <div className="text-center py-8">
                        <Bell size={32} className="text-gray-300 mx-auto mb-2" />
                        <p className="text-[13px] text-gray-500 font-['Poppins',sans-serif]">
                          No notifications on this date
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {getNotificationsForDate(selectedDate).map((n) => card(n, true))}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="text-center py-12">
                    <CalendarIcon size={48} className="text-gray-300 mx-auto mb-3" />
                    <p className="text-[13px] text-gray-500 font-['Poppins',sans-serif] mb-1">
                      Click on a date
                    </p>
                    <p className="text-[12px] text-gray-400 font-['Poppins',sans-serif]">
                      to view notifications
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : (
        /* List View */
        <div className="bg-white rounded-xl border border-gray-200 overflow-hidden">
          <div className="p-6">
            <div className="space-y-3">
              {filteredNotifications.length === 0 ? (
                <div className="text-center py-12">
                  <Bell size={48} className="text-gray-300 mx-auto mb-3" />
                  <p className="text-[14px] text-gray-500 font-['Poppins',sans-serif]">
                    {status === 'connecting' ? 'Loading…' : notifications.length ? 'No notifications match your filters' : 'No notifications yet'}
                  </p>
                </div>
              ) : (
                filteredNotifications.map((n) => card(n))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add/Edit Modal */}
      {showAddEditModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden">
            <div className="bg-[#F8FAFC] border-b border-gray-200 p-4 flex items-center justify-between">
              <h3 className="text-[18px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">
                {editingNotification ? 'Edit Notification' : 'Add New Notification'}
              </h3>
              <button
                onClick={() => setShowAddEditModal(false)}
                className="p-1 hover:bg-gray-200 rounded transition-colors"
              >
                <X size={20} className="text-gray-600" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto max-h-[calc(90vh-140px)]">
              <div className="space-y-4">
                {!editingNotification && (
                  <SingleSelectDropdown
                    options={READY_MESSAGES.map((m) => m.titleEn)}
                    value={READY_MESSAGES.find((m) => m.titleEn === formData.titleEn)?.titleEn ?? ''}
                    onChange={(v) => { const m = READY_MESSAGES.find((x) => x.titleEn === v); if (m) set(m); }}
                    placeholder="Start from a ready message (optional)"
                  />
                )}

                {/* English Title */}
                <div>
                  <label className="block text-[13px] font-medium text-gray-700 mb-1.5 font-['Poppins',sans-serif]">
                    Title (English)
                  </label>
                  <input
                    type="text"
                    value={formData.titleEn}
                    onChange={(e) => setFormData({ ...formData, titleEn: e.target.value })}
                    placeholder="Enter notification title in English"
                    className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/50 focus:border-[#4EBEE3] text-[14px] font-['Poppins',sans-serif]"
                  />
                </div>

                {/* Arabic Title */}
                <div>
                  <label className="block text-[13px] font-medium text-gray-700 mb-1.5 font-['Poppins',sans-serif]">
                    Title (Arabic)
                  </label>
                  <input
                    type="text"
                    value={formData.titleAr}
                    onChange={(e) => setFormData({ ...formData, titleAr: e.target.value })}
                    placeholder="أدخل عنوان الإشعار بالعربية"
                    dir="rtl"
                    className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/50 focus:border-[#4EBEE3] text-[14px] font-['Poppins',sans-serif]"
                  />
                </div>

                {/* English Message */}
                <div>
                  <label className="block text-[13px] font-medium text-gray-700 mb-1.5 font-['Poppins',sans-serif]">
                    Message (English)
                  </label>
                  <textarea
                    value={formData.bodyEn}
                    onChange={(e) => setFormData({ ...formData, bodyEn: e.target.value })}
                    placeholder="Enter notification message in English"
                    rows={3}
                    className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/50 focus:border-[#4EBEE3] text-[14px] font-['Poppins',sans-serif] resize-none"
                  />
                </div>

                {/* Arabic Message */}
                <div>
                  <label className="block text-[13px] font-medium text-gray-700 mb-1.5 font-['Poppins',sans-serif]">
                    Message (Arabic)
                  </label>
                  <textarea
                    value={formData.bodyAr}
                    onChange={(e) => setFormData({ ...formData, bodyAr: e.target.value })}
                    placeholder="أدخل رسالة الإشعار بالعربية"
                    dir="rtl"
                    rows={3}
                    className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/50 focus:border-[#4EBEE3] text-[14px] font-['Poppins',sans-serif] resize-none"
                  />
                </div>

                {/* Audience Selection */}
                <div>
                  <label className="block text-[13px] font-medium text-gray-700 mb-2 font-['Poppins',sans-serif]">
                    Audience
                  </label>
                  <div className="flex gap-2">
                    {([['all', 'All rooms'], ['groups', 'Groups'], ['rooms', 'Rooms']] as const).map(([to, label]) => (
                      <button key={to} type="button" onClick={() => set({ to })} className={pill(formData.to === to)}>{label}</button>
                    ))}
                  </div>
                  {formData.to === 'groups' && (
                    <div className="mt-2">
                      <MultiSelectDropdown options={groups.map((g) => ({ value: g.id, label: g.name }))} selectedValues={formData.groups} onChange={(v) => set({ groups: v })}
                        placeholder={groups.length ? 'Choose groups' : 'No groups yet. Add them in Groupings'} disabled={!groups.length} showSelectAll={false} portal />
                    </div>
                  )}
                  {formData.to === 'rooms' && (
                    <div className="mt-2">
                      <input list="notice-rooms" value={formData.roomsText} onChange={(e) => set({ roomsText: e.target.value })} placeholder="101, 102-1 (room 102, bed 1)"
                        className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/50 focus:border-[#4EBEE3] text-[14px] font-['Poppins',sans-serif]" />
                      <datalist id="notice-rooms">{knownRooms.map((r) => <option key={r} value={r} />)}</datalist>
                    </div>
                  )}
                </div>

                {/* How it shows */}
                <div>
                  <label className="block text-[13px] font-medium text-gray-700 mb-2 font-['Poppins',sans-serif]">
                    On the Screen
                  </label>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => set({ showAs: 'card' })} className={pill(formData.showAs === 'card')}>Closes by itself</button>
                    <button type="button" onClick={() => set({ showAs: 'popup' })} className={pill(formData.showAs === 'popup')}>Stays until OK is pressed</button>
                  </div>
                </div>

                {/* Send Option Selection */}
                <div>
                  <label className="block text-[13px] font-medium text-gray-700 mb-2 font-['Poppins',sans-serif]">
                    When to Send
                  </label>
                  <div className="flex gap-2">
                    <button type="button" onClick={() => set({ now: false })} className={pill(!formData.now)}>Schedule for Later</button>
                    <button type="button" onClick={() => set({ now: true })} className={pill(formData.now)}>Send Now</button>
                  </div>
                </div>

                {/* Date and Time - Only show when Scheduled */}
                {!formData.now && (
                  <>
                    <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-[13px] font-medium text-gray-700 mb-1.5 font-['Poppins',sans-serif]">
                        Schedule Date
                      </label>
                      <input
                        type="date"
                        value={formData.date}
                        onChange={(e) => set({ date: e.target.value })}
                        min={editingNotification?.repeat ? undefined : hospitalNow().date}
                        className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/50 focus:border-[#4EBEE3] text-[14px] font-['Poppins',sans-serif]"
                      />
                    </div>
                    <div>
                      <label className="block text-[13px] font-medium text-gray-700 mb-1.5 font-['Poppins',sans-serif]">
                        Schedule Time
                      </label>
                      <input
                        type="time"
                        value={formData.time}
                        onChange={(e) => set({ time: e.target.value })}
                        className="w-full px-3 py-2.5 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/50 focus:border-[#4EBEE3] text-[14px] font-['Poppins',sans-serif]"
                      />
                    </div>
                  </div>

                  {/* Recurring Checkbox */}
                  <div>
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={!!formData.repeat}
                        onChange={(e) => set({ repeat: e.target.checked ? 'daily' : null })}
                        className="w-4 h-4 rounded border-2 border-gray-300 text-[#4EBEE3] focus:ring-2 focus:ring-[#4EBEE3]/20 cursor-pointer accent-[#4EBEE3]"
                      />
                      <span className="text-[13px] font-medium text-gray-700 font-['Poppins',sans-serif]">
                        Repeat this notification
                      </span>
                    </label>
                  </div>

                  {/* Recurring Settings */}
                  {formData.repeat && (
                    <div className="bg-[#F8FAFC] rounded-lg p-4 space-y-4 border border-gray-200">
                      {/* Frequency Selector */}
                      <div>
                        <label className="block text-[13px] font-medium text-gray-700 mb-2 font-['Poppins',sans-serif]">
                          Repeat Frequency
                        </label>
                        <div className="grid grid-cols-4 gap-2">
                          {(['daily', 'weekly', 'monthly', 'yearly'] as const).map((type) => (
                            <button
                              key={type}
                              type="button"
                              onClick={() => set({ repeat: type, day: type === 'monthly' ? formData.day ?? (Number(formData.date.slice(8)) || 1) : null })}
                              className={`px-3 py-2 rounded-lg text-[12px] font-medium font-['Poppins',sans-serif] transition-all capitalize ${
                                formData.repeat === type
                                  ? 'bg-[#4EBEE3] text-white shadow-sm'
                                  : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
                              }`}
                            >
                              {type}
                            </button>
                          ))}
                        </div>
                      </div>

                      {/* Weekly - Day Selection */}
                      {formData.repeat === 'weekly' && (
                        <div>
                          <label className="block text-[13px] font-medium text-gray-700 mb-2 font-['Poppins',sans-serif]">
                            Repeat On
                          </label>
                          <div className="flex flex-wrap gap-2">
                            {DAY_NAMES.map((day) => (
                              <button
                                key={day}
                                type="button"
                                onClick={() => set({ days: formData.days.includes(day) ? formData.days.filter((d) => d !== day) : [...formData.days, day] })}
                                className={`w-10 h-10 rounded-lg text-[12px] font-medium font-['Poppins',sans-serif] transition-all ${
                                  formData.days.includes(day)
                                    ? 'bg-[#4EBEE3] text-white shadow-sm'
                                    : 'bg-white text-gray-700 hover:bg-gray-100 border border-gray-200'
                                }`}
                              >
                                {day}
                              </button>
                            ))}
                          </div>
                          {formData.days.length > 0 && (
                            <p className="text-[11px] text-gray-600 mt-2 font-['Poppins',sans-serif]">
                              Repeats every {formData.days.join(', ')}
                            </p>
                          )}
                        </div>
                      )}

                      {/* Monthly - Day of Month */}
                      {formData.repeat === 'monthly' && (
                        <div>
                          <label className="block text-[13px] font-medium text-gray-700 mb-1.5 font-['Poppins',sans-serif]">
                            Day of Month
                          </label>
                          <select
                            value={formData.day ?? 1}
                            onChange={(e) => set({ day: parseInt(e.target.value) })}
                            className="w-full px-3 py-2.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/50 focus:border-[#4EBEE3] text-[14px] font-['Poppins',sans-serif] bg-white"
                          >
                            {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
                              <option key={day} value={day}>
                                Day {day} of every month
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {/* End Date */}
                      <div>
                        <label className="block text-[13px] font-medium text-gray-700 mb-1.5 font-['Poppins',sans-serif]">
                          End Date (Optional)
                        </label>
                        <input
                          type="date"
                          value={formData.until ?? ''}
                          onChange={(e) => set({ until: e.target.value || null })}
                          min={formData.date || hospitalNow().date}
                          className="w-full px-3 py-2.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#4EBEE3]/50 focus:border-[#4EBEE3] text-[14px] font-['Poppins',sans-serif] bg-white"
                        />
                        <p className="text-[11px] text-gray-500 mt-1 font-['Poppins',sans-serif]">
                          Leave empty to repeat indefinitely
                        </p>
                      </div>
                    </div>
                  )}
                  </>
                )}
              </div>
            </div>

            <div className="bg-gray-50 border-t border-gray-200 p-4 flex items-center justify-end gap-3">
              <button
                onClick={() => setShowAddEditModal(false)}
                className="px-4 py-2 text-[14px] font-medium text-gray-700 hover:bg-gray-200 rounded-lg transition-colors font-['Poppins',sans-serif]"
              >
                Cancel
              </button>
              <button
                onClick={() => void handleSaveNotification()}
                disabled={saving}
                className="px-4 py-2 text-[14px] font-medium bg-[#4EBEE3] hover:bg-[#3DA5CA] text-white rounded-lg transition-colors font-['Poppins',sans-serif] shadow-sm"
              >
                {saving ? 'Saving…' : formData.now ? 'Send Now' : editingNotification ? 'Update Notification' : 'Schedule Notification'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}