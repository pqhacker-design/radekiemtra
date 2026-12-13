import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Key,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  ExternalLink,
  AlertTriangle,
  HardDrive,
  Check,
  Link2,
} from 'lucide-react';
import { AppSettings, ReasoningLevel } from '../types';
import { callGeminiApi, formatModelDisplayName, normalizeSelectedModel, sanitizeApiKey } from '../services/geminiClient';
import { KNTT_DEFAULT_DRIVE_LINKS, KNTT_DRIVE_LINK_ITEMS, normalizeTextbookUrl } from '../config/knttDriveLinks';

interface SettingsViewProps {
  settings: AppSettings;
  onSaveSettings: (newSettings: AppSettings) => void;
  onClearAllData: () => void;
}

const GEMINI_MODELS = [
  {
    id: 'auto-reasoning',
    name: 'Tự động ưu tiên suy luận cao (Khuyên dùng)',
    badge: 'Ưu Tiên Suy Luận Sâu → Tự Động Dự Phòng',
    badgeClass: 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800',
    description: 'Luôn chạy mô hình suy luận sâu nhất (Gemini 4 Hydrogen XHIGH → HIGH) trước để tính toán chính xác và phân hóa tốt; chỉ chuyển sang Gemini 3.5 Flash Lite nếu bận hoặc vượt thời gian.',
  },
  {
    id: 'gemini-4-hydrogen',
    name: 'Gemini 4 Hydrogen (Chuyên Suy Luận Toán)',
    badge: 'Độ Chính Xác & Phân Hóa Cao',
    badgeClass: 'bg-purple-100 dark:bg-purple-950 text-purple-800 dark:text-purple-300 border border-purple-300 dark:border-purple-800',
    description: 'Ưu tiên suy luận đa bước cho đề Toán THCS, bài toán Tự luận nhiều ý và câu Vận dụng cao (VDC). Vẫn có tự động dự phòng nếu máy chủ quá tải.',
  },
  {
    id: 'gemini-3.5-flash-lite',
    name: 'Gemini 3.5 Flash Lite (Suy Luận Nhanh)',
    badge: 'Tốc Độ Cao & Tiết Kiệm Quota',
    badgeClass: 'bg-cyan-100 dark:bg-cyan-950 text-cyan-800 dark:text-cyan-300 border border-cyan-300 dark:border-cyan-800',
    description: 'Ưu tiên mô hình nhẹ tốc độ cao có bật suy luận chuẩn (HIGH); tự động chuyển sang Gemini 4 Hydrogen nếu cần.',
  },
];

const REASONING_LEVELS: Array<{
  id: ReasoningLevel;
  label: string;
  tag: string;
  desc: string;
}> = [
  {
    id: 'XHIGH',
    label: 'Cực sâu (XHIGH)',
    tag: 'Khuyên dùng',
    desc: 'Suy luận tối đa cho bài toán khó, chứng minh hình học và câu phân hóa VDC.',
  },
  {
    id: 'HIGH',
    label: 'Cao (HIGH)',
    tag: 'Chuẩn Toán',
    desc: 'Cân bằng giữa độ chính xác toán học cao và thời gian sinh đề ổn định.',
  },
  {
    id: 'MEDIUM',
    label: 'Trung bình (MEDIUM)',
    tag: 'Cân bằng',
    desc: 'Tốc độ khá nhanh, phù hợp kiểm tra thường xuyên 15 phút.',
  },
  {
    id: 'LOW',
    label: 'Nhanh (LOW)',
    tag: 'Tốc độ',
    desc: 'Ưu tiên tốc độ phản hồi nhanh nhất, ít suy luận sâu.',
  },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onSaveSettings,
  onClearAllData,
}) => {
  const [schoolName, setSchoolName] = useState(settings.defaultSchoolName || 'Trường THCS Bình San - Mỹ Đức');
  const [departmentName, setDepartmentName] = useState(settings.defaultDepartmentName || 'Sở Giáo dục và Đào tạo');
  const [teacherName, setTeacherName] = useState(settings.defaultTeacherName || 'Giáo viên');
  const [customApiKey, setCustomApiKey] = useState(settings.customApiKey || '');
  const [selectedModel, setSelectedModel] = useState(normalizeSelectedModel(settings.selectedModel));
  const [reasoningLevel, setReasoningLevel] = useState<ReasoningLevel>(settings.reasoningLevel || 'XHIGH');
  const [includeAuthorHeaderDocx, setIncludeAuthorHeaderDocx] = useState(
    settings.includeAuthorHeaderDocx !== false
  );
  const [knttDriveLinks, setKnttDriveLinks] = useState<Record<string, string>>(
    settings.knttDriveLinks || {}
  );
  const [showApiKey, setShowApiKey] = useState(false);

  const [savedSuccess, setSavedSuccess] = useState(false);
  const [showClearConfirmModal, setShowClearConfirmModal] = useState(false);
  const [clearedSuccess, setClearedSuccess] = useState(false);

  const [apiTesting, setApiTesting] = useState(false);
  const [apiStatus, setApiStatus] = useState<{ type: 'success' | 'error' | null; message: string }>({
    type: null,
    message: '',
  });

  const handleTestApiKey = async () => {
    setApiTesting(true);
    setApiStatus({ type: null, message: '' });

    const cleanedKey = sanitizeApiKey(customApiKey);

    try {
      const res = await callGeminiApi({
        prompt: 'Hãy trả lời ngắn: "Kết nối thành công API Gemini cho hệ thống ra đề thi."',
        customApiKey: cleanedKey,
        model: selectedModel,
        reasoningLevel,
      });

      if (res && res.trim().length > 0) {
        setApiStatus({
          type: 'success',
          message: `Kết nối thành công! Chế độ ${formatModelDisplayName(selectedModel)} (${reasoningLevel}) đã phản hồi tốt.`,
        });
      } else {
        setApiStatus({
          type: 'error',
          message: 'Không nhận được phản hồi từ AI. Vui lòng kiểm tra lại API Key.',
        });
      }
    } catch (err: any) {
      setApiStatus({
        type: 'error',
        message: err.message || 'Lỗi kiểm tra API Key.',
      });
    } finally {
      setApiTesting(false);
    }
  };

  const handleSave = () => {
    const cleanedKey = sanitizeApiKey(customApiKey);
    const cleanedDriveLinks: Record<string, string> = {};
    Object.entries(knttDriveLinks).forEach(([k, v]) => {
      const trimmed = String(v || '').trim();
      if (trimmed) cleanedDriveLinks[k] = trimmed;
    });
    const updated: AppSettings = {
      ...settings,
      defaultSchoolName: schoolName.trim(),
      defaultDepartmentName: departmentName.trim(),
      defaultTeacherName: teacherName.trim(),
      customApiKey: cleanedKey,
      selectedModel,
      reasoningLevel,
      includeAuthorHeaderDocx,
      knttDriveLinks: cleanedDriveLinks,
    };

    onSaveSettings(updated);
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2500);
  };

  const handleConfirmClear = () => {
    onClearAllData();
    setShowClearConfirmModal(false);
    setClearedSuccess(true);
    setTimeout(() => setClearedSuccess(false), 3000);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 pb-16">
      {/* Page Header */}
      <div>
        <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
          Cài Đặt Hệ Thống
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Quản lý mô hình trí tuệ nhân tạo, API Key Gemini và thông tin mặc định xuất bản đề thi.
        </p>
      </div>

      {/* Section 1: AI Model & API Key */}
      <div className="glass-card p-6 md:p-8 space-y-6">
        <div className="flex items-center gap-3 border-b border-slate-200/60 dark:border-slate-800/60 pb-4">
          <div className="p-2.5 rounded-2xl bg-emerald-500/10 text-emerald-500">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Cấu Hình Trí Tuệ Nhân Tạo (Gemini AI)
            </h3>
            <p className="text-xs text-slate-500">
              Chọn mô hình tạo đề và cung cấp API Key từ Google AI Studio
            </p>
          </div>
        </div>

        {/* Model Selection */}
        <div className="space-y-3">
          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
            Chiến Lược Ưu Tiên Mô Hình AI Suy Luận Cao
          </label>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {GEMINI_MODELS.map((m) => {
              const isSelected = selectedModel === m.id;
              return (
                <div
                  key={m.id}
                  onClick={() => setSelectedModel(m.id)}
                  className={`p-4 rounded-2xl border transition-all cursor-pointer flex flex-col justify-between space-y-2 ${
                    isSelected
                      ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/30 ring-2 ring-emerald-500/20'
                      : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-white dark:bg-slate-900'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-bold text-sm text-slate-900 dark:text-white leading-snug">
                      {m.name}
                    </span>
                    <div
                      className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 mt-0.5 ${
                        isSelected
                          ? 'border-emerald-500 bg-emerald-500 text-white'
                          : 'border-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {isSelected && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                    </div>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-block self-start ${m.badgeClass}`}>
                    {m.badge}
                  </span>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    {m.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Reasoning Depth Selector */}
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              Mức Độ Suy Luận Ưu Tiên (Reasoning Depth)
            </label>
            <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
              Thứ tự tự động dự phòng:{' '}
              {selectedModel === 'gemini-3.5-flash-lite'
                ? '3.5 Flash Lite (HIGH) → 4 Hydrogen (HIGH) → 3.5 Flash Lite (LOW)'
                : `4 Hydrogen (${reasoningLevel}) → 4 Hydrogen (HIGH/MEDIUM) → 3.5 Flash Lite (HIGH/LOW)`}
            </span>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
            {REASONING_LEVELS.map((lvl) => {
              const active = reasoningLevel === lvl.id;
              return (
                <button
                  key={lvl.id}
                  type="button"
                  onClick={() => setReasoningLevel(lvl.id)}
                  className={`p-3 rounded-xl border text-left transition-all cursor-pointer space-y-1 ${
                    active
                      ? 'border-teal-500 bg-teal-50/70 dark:bg-teal-950/40 ring-2 ring-teal-500/20'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white">
                      {lvl.label}
                    </span>
                    {active && <Check className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                    {lvl.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* API Key Input */}
        <div className="space-y-2 pt-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
              Gemini API Key Cá Nhân (Tùy Chọn)
            </label>
            <a
              href="https://aistudio.google.com/app/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1 font-semibold"
            >
              <span>Lấy API Key miễn phí tại Google</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <div className="relative">
            <Key className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
            <input
              type={showApiKey ? 'text' : 'password'}
              value={customApiKey}
              onChange={(e) => setCustomApiKey(e.target.value)}
              placeholder="Nhập khóa API Key của bạn (bắt đầu bằng AIzaSy...)"
              className="w-full pl-10 pr-24 py-2.5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
            />
            <button
              type="button"
              onClick={() => setShowApiKey(!showApiKey)}
              className="absolute right-3 top-2.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 cursor-pointer"
            >
              {showApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          </div>
          <p className="text-[11px] text-slate-500">
            Nếu để trống, hệ thống sẽ sử dụng API Key mặc định của máy chủ để phục vụ bạn.
          </p>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleTestApiKey}
              disabled={apiTesting}
              className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${apiTesting ? 'animate-spin' : ''}`} />
              <span>{apiTesting ? 'Đang kiểm tra...' : 'Kiểm tra kết nối AI'}</span>
            </button>
          </div>

          {apiStatus.type && (
            <div
              className={`p-3 rounded-xl text-xs font-medium border flex items-center gap-2 ${
                apiStatus.type === 'success'
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800'
                  : 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800'
              }`}
            >
              {apiStatus.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
              )}
              <span>{apiStatus.message}</span>
            </div>
          )}
        </div>
      </div>

      {/* Section 2: School & Header Defaults */}
      <div className="glass-card p-6 md:p-8 space-y-6">
        <div className="flex items-center gap-3 border-b border-slate-200/60 dark:border-slate-800/60 pb-4">
          <div className="p-2.5 rounded-2xl bg-indigo-500/10 text-indigo-500">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Thông Tin Trường & Xuất Bản Đề Thi
            </h3>
            <p className="text-xs text-slate-500">
              Thông tin sẽ tự động điền vào tiêu đề phần đầu các tệp đề thi Word, PDF
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Tên Cơ quan chủ quản
            </label>
            <input
              type="text"
              value={departmentName}
              onChange={(e) => setDepartmentName(e.target.value)}
              placeholder="Ví dụ: Sở Giáo dục và Đào tạo Hà Nội"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Tên Trường Học
            </label>
            <input
              type="text"
              value={schoolName}
              onChange={(e) => setSchoolName(e.target.value)}
              placeholder="Ví dụ: Trường THCS Bình San"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
            />
          </div>

          <div className="space-y-1.5 md:col-span-2">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
              Tên Giáo Viên Biên Soạn
            </label>
            <input
              type="text"
              value={teacherName}
              onChange={(e) => setTeacherName(e.target.value)}
              placeholder="Ví dụ: Nguyễn Văn A"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:ring-2 focus:ring-emerald-500 focus:outline-hidden"
            />
          </div>

          {/* Option: Chèn thông tin tác giả vào Header file Word */}
          <div className="md:col-span-2 pt-3 border-t border-slate-200/60 dark:border-slate-800/60">
            <label className="flex items-start gap-3 cursor-pointer group">
              <input
                type="checkbox"
                checked={includeAuthorHeaderDocx}
                onChange={(e) => setIncludeAuthorHeaderDocx(e.target.checked)}
                className="mt-0.5 rounded-md border-slate-300 dark:border-slate-700 text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
              />
              <div>
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition-colors">
                  Chèn thông tin tác giả vào Header đầu trang file Word (.docx) khi xuất
                </span>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Thông tin tác giả (Thầy Ngô Thanh Hùng - GV THCS Bình San - Mỹ Đức, Hà Tiên - ĐT/Zalo: 0913117321) sẽ được đặt ở lề trên (Running Header) của tệp Word, hoàn toàn không làm xô lệch câu hỏi hay bảng ma trận/đặc tả của đề thi.
                </p>
              </div>
            </label>
          </div>
        </div>

        {/* Save Button */}
        <div className="pt-2 flex items-center justify-between">
          <button
            type="button"
            onClick={handleSave}
            className="btn-glow-emerald px-6 py-2.5 rounded-xl text-white font-bold text-xs flex items-center gap-2 cursor-pointer shadow-md"
          >
            <Save className="w-4 h-4" />
            <span>Lưu Toàn Bộ Cài Đặt</span>
          </button>

          {savedSuccess && (
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4" />
              Đã lưu thành công!
            </span>
          )}
        </div>
      </div>

      {/* Section 2b: Google Drive Links for 8 KNTT Math Textbooks */}
      <div className="glass-card p-6 md:p-8 space-y-5">
        <div className="flex items-center gap-3 border-b border-slate-200/60 dark:border-slate-800/60 pb-4">
          <div className="p-2.5 rounded-2xl bg-teal-500/10 text-teal-600 dark:text-teal-400">
            <Link2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Link Google Drive — 8 Cuốn SGK Toán KNTT (Lớp 6–9)
            </h3>
            <p className="text-xs text-slate-500">
              Dùng cho nút "Xem SGK" mà không cần tải file PDF nặng lên Vercel (bật chế độ chia sẻ "Bất kỳ ai có đường liên kết")
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {KNTT_DRIVE_LINK_ITEMS.map((item) => {
            const val = knttDriveLinks[item.id] ?? '';
            const defaultVal = KNTT_DEFAULT_DRIVE_LINKS[item.id] || '';
            const parsed = normalizeTextbookUrl(val);
            return (
              <div key={item.id} className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                    {item.label}
                  </label>
                  {val.trim() ? (
                    <span
                      className={`text-[10px] font-bold ${
                        parsed.isConfigured
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {parsed.isConfigured ? '✓ Link tùy chỉnh' : '⚠ Chưa hợp lệ'}
                    </span>
                  ) : defaultVal ? (
                    <span className="text-[10px] font-bold text-teal-600 dark:text-teal-400">
                      ✓ Đã gắn mặc định
                    </span>
                  ) : null}
                </div>
                <input
                  type="url"
                  value={val}
                  onChange={(e) =>
                    setKnttDriveLinks((prev) => ({
                      ...prev,
                      [item.id]: e.target.value,
                    }))
                  }
                  placeholder={defaultVal || `https://drive.google.com/file/d/.../view (${item.envKey})`}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white text-xs focus:ring-2 focus:ring-teal-500 focus:outline-hidden"
                />
              </div>
            );
          })}
        </div>

        <div className="pt-1 flex items-center justify-between">
          <button
            type="button"
            onClick={handleSave}
            className="btn-glow-emerald px-5 py-2 rounded-xl text-white font-bold text-xs flex items-center gap-2 cursor-pointer shadow-md"
          >
            <Save className="w-4 h-4" />
            <span>Lưu Link Google Drive</span>
          </button>
          {savedSuccess && (
            <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              Đã lưu!
            </span>
          )}
        </div>
      </div>

      {/* Section 3: Data Management */}
      <div className="glass-card p-6 md:p-8 space-y-4 border-rose-200/50 dark:border-rose-900/30">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-2xl bg-rose-500/10 text-rose-500">
            <Trash2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              Quản Lý Bộ Nhớ Cục Bộ
            </h3>
            <p className="text-xs text-slate-500">
              Xóa sạch danh sách các đề kiểm tra và câu hỏi đã tạo trên trình duyệt
            </p>
          </div>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Toàn bộ đề thi đã tạo và ngân hàng câu hỏi được lưu trữ an toàn trong bộ nhớ máy tính (LocalStorage). Nếu bạn muốn giải phóng dung lượng hoặc làm mới hệ thống, hãy sử dụng tùy chọn này.
        </p>

        <div className="pt-2">
          <button
            type="button"
            onClick={() => setShowClearConfirmModal(true)}
            className="px-4 py-2.5 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/40 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-900 text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>Xóa Sạch Dữ Liệu Bộ Nhớ</span>
          </button>
        </div>

        {clearedSuccess && (
          <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            Đã xóa sạch bộ nhớ đề thi và làm mới hệ thống.
          </div>
        )}
      </div>

      {/* Clear Confirmation Modal */}
      {showClearConfirmModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-200">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4 text-center">
            <div className="w-12 h-12 bg-rose-100 dark:bg-rose-950 text-rose-600 rounded-2xl flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              Xác nhận xóa toàn bộ dữ liệu?
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Thao tác này sẽ xóa vĩnh viễn tất cả đề thi, ma trận, bản đặc tả và ngân hàng câu hỏi đã lưu. Hành động này không thể hoàn tác.
            </p>
            <div className="flex items-center space-x-3 pt-2">
              <button
                type="button"
                onClick={() => setShowClearConfirmModal(false)}
                className="flex-1 py-2.5 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold cursor-pointer"
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleConfirmClear}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold cursor-pointer shadow-sm"
              >
                Xóa sạch
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
